/**
 * Suggests map pins for DUSIB night shelters whose own page gives none, for a
 * person to approve on /dev/shelters (npm run dev). Nothing reaches users
 * until it is approved (lib/cold/shelter-locations.ts).
 *
 *   npm run shelters:suggest               every unpinned shelter not yet reviewed
 *   npm run shelters:suggest -- --limit 20 the first 20
 *   npm run shelters:suggest -- --again    reviewed ones too
 *
 * Siblings first (no AI), then AI turns the name into a search, OpenStreetMap
 * Nominatim finds candidates inside Delhi (one request a second, cached in
 * .cache/nominatim/), and AI picks one or none. Writes
 * data/shelter-location-suggestions.json. Shelter names are public DUSIB data.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { askConfigFromEnv } from "../../lib/ask/config";
import { askEngine } from "../../lib/ask/engine";
import type { Thinker } from "../../lib/ask/providers/types";
import { districtAt } from "../../lib/cold/districts";
import { localShelters } from "../../lib/cold/local-shelters";
import type { ReviewsFile } from "../../lib/cold/shelter-locations";
import {
  fromSiblings, JUDGE_SCHEMA, JUDGE_SYSTEM, judgeUserMessage, parseJudge, parseNominatim, parseQueries, QUERY_SCHEMA, QUERY_SYSTEM, siteStem,
  type Candidate, type Suggestion,
} from "../../lib/cold/shelter-match";
import type { Shelter } from "../../lib/cold/shelters";

const args = process.argv.slice(2);
const limit = Number(args[args.indexOf("--limit") + 1]) || Infinity;
const again = args.includes("--again");
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const engine = askEngine(askConfigFromEnv(process.env, { gemini: process.env.GEMINI_API_KEY, sarvam: process.env.SARVAM_API_KEY }));
if (!engine.think.length) {
  console.error("No provider keys: set SARVAM_API_KEY and/or GEMINI_API_KEY (see .env.example).");
  process.exit(2);
}

/** The first provider that answers; null when none can. */
async function think(system: string, user: string, schema: Record<string, unknown>): Promise<unknown> {
  for (const t of engine.think as Thinker[]) {
    try {
      return await t.json(system, user, schema, AbortSignal.timeout(20000));
    } catch {
      // the next provider
    }
  }
  return null;
}

// ------------------------------------------------------------------ Nominatim, politely

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
/** Identifies the app, as Nominatim's usage policy asks; no personal details. */
const USER_AGENT = "ClearAir/1.0 (night shelter locations; occasional)";
const CACHE = join(process.cwd(), ".cache/nominatim");
mkdirSync(CACHE, { recursive: true });
let lastRequest = 0;

async function search(query: string): Promise<Candidate[]> {
  const file = join(CACHE, createHash("sha1").update(query.toLowerCase()).digest("hex") + ".json");
  if (existsSync(file)) return parseNominatim(JSON.parse(readFileSync(file, "utf8")));
  const wait = lastRequest + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequest = Date.now();
  const url = `${NOMINATIM}?${new URLSearchParams({
    q: `${query}, Delhi`, format: "jsonv2", limit: "8", countrycodes: "in", viewbox: "76.83,28.9,77.35,28.4", bounded: "1",
  })}`;
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT, "accept-language": "en" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const raw = await res.json();
  writeFileSync(file, JSON.stringify(raw));
  return parseNominatim(raw);
}

// ------------------------------------------------------------------ Run

const now = new Date();
const data = await localShelters(now);
if (!data) {
  console.error("No DUSIB report: the occupancy page is unavailable and there is no saved copy.");
  process.exit(1);
}
const reviewsPath = join(process.cwd(), "data/shelter-location-reviews.json");
const reviews = (JSON.parse(readFileSync(reviewsPath, "utf8")) as ReviewsFile).reviews;
const located = data.shelters.filter((s) => s.location);
const pending = data.shelters.filter((s) => !s.location && (again || !reviews[s.nsid])).slice(0, limit);
console.log(`${data.shelters.length} shelters · ${located.length} pinned · ${pending.length} to suggest (report ${data.reportedAt.slice(0, 10)})`);

type Found = Pick<Suggestion, "point" | "confidence" | "reason" | "evidence" | "method"> | { unresolved: string };
/** One answer per site: shelters on the same site share a search and a verdict. */
const bySite = new Map<string, Found>();

async function locate(s: Shelter): Promise<Found> {
  const sib = fromSiblings(s, located);
  if (sib) return { ...sib, method: "sibling" };
  const site = siteStem(s.name);
  const known = bySite.get(site);
  if (known) return known;
  const queries = parseQueries(await think(QUERY_SYSTEM, `Shelter name: ${JSON.stringify(s.name)}`, QUERY_SCHEMA as unknown as Record<string, unknown>));
  let found: Found = { unresolved: queries.length ? "No map result matched the name." : "The name names no place to search for." };
  for (const query of queries) {
    const candidates = await search(query);
    if (!candidates.length) continue;
    const verdict = parseJudge(await think(JUDGE_SYSTEM, judgeUserMessage(s.name, candidates), JUDGE_SCHEMA as unknown as Record<string, unknown>), candidates, s.name);
    if (!verdict) continue;
    found = {
      method: "map-search",
      point: verdict.candidate.point,
      confidence: verdict.confidence,
      reason: verdict.reason,
      evidence: { query, match: { name: verdict.candidate.name, category: verdict.candidate.category, osm: verdict.candidate.osm } },
    };
    break;
  }
  if (site.length >= 5) bySite.set(site, found);
  return found;
}

const suggestions: (Suggestion & { district: string })[] = [];
const unresolved: { nsid: number; code: string; name: string; reason: string }[] = [];
for (const [i, s] of pending.entries()) {
  try {
    const f = await locate(s);
    if ("unresolved" in f) unresolved.push({ nsid: s.nsid, code: s.code, name: s.name, reason: f.unresolved });
    else suggestions.push({ nsid: s.nsid, code: s.code, name: s.name, section: s.section, capacity: s.capacity, ...f, district: districtAt(f.point).id });
  } catch (err) {
    unresolved.push({ nsid: s.nsid, code: s.code, name: s.name, reason: `Lookup failed: ${(err as Error).message}` });
  }
  if ((i + 1) % 10 === 0) process.stdout.write(`${i + 1}/${pending.length} `);
}
process.stdout.write("\n");

const order = { high: 0, medium: 1, low: 2 } as const;
suggestions.sort((a, b) => order[a.confidence] - order[b.confidence] || a.nsid - b.nsid);
const out = {
  about: "Suggested pins for DUSIB shelters without one, for review on /dev/shelters. Not used until approved. OpenStreetMap results: © OpenStreetMap contributors, ODbL.",
  generatedAt: now.toISOString(),
  report: data.reportedAt,
  suggestions,
  unresolved,
};
writeFileSync(join(process.cwd(), "data/shelter-location-suggestions.json"), JSON.stringify(out, null, 1) + "\n");
const count = (c: string) => suggestions.filter((s) => s.confidence === c).length;
const method = (m: string) => suggestions.filter((s) => s.method === m).length;
console.log(`Suggested ${suggestions.length} (high ${count("high")}, medium ${count("medium")}, low ${count("low")}; siblings ${method("sibling")}, map search ${method("map-search")}) · unresolved ${unresolved.length}`);
console.log("Review them: npm run dev, then open http://localhost:3000/dev/shelters");
