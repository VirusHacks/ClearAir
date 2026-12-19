/**
 * Builds data/delhi-shelter-locations.json from DUSIB's public pages: the
 * occupancy index (all shelters) and each shelter's detail page (its map
 * point). Polite: each page is fetched once, one per second, and cached in
 * .cache/dusib/ (git-ignored). Personal contacts on those pages are never kept.
 *
 *   node scripts/delhi/fetch-shelters.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DUSIB_INDEX_URL, DUSIB_USER_AGENT, dusibDetailUrl, parseDetailLocation, parseOccupancyReport } from "../../lib/cold/dusib.ts";
import { toLocationFile } from "./lib/shelter-locations.ts";

const CACHE = join(process.cwd(), ".cache/dusib");
const OUT = join(process.cwd(), "data/delhi-shelter-locations.json");
mkdirSync(join(CACHE, "detail"), { recursive: true });

async function get(url: string, file: string): Promise<string> {
  if (existsSync(file)) return readFileSync(file, "utf8");
  await new Promise((r) => setTimeout(r, 1000));
  const res = await fetch(url, { headers: { "user-agent": DUSIB_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  writeFileSync(file, text);
  return text;
}

const report = parseOccupancyReport(await get(DUSIB_INDEX_URL, join(CACHE, "index.html")));
const found: Record<number, { lat: number; lon: number } | null> = {};
for (const [i, s] of report.shelters.entries()) {
  try {
    found[s.nsid] = parseDetailLocation(await get(dusibDetailUrl(s.nsid), join(CACHE, "detail", `${s.nsid}.html`)));
  } catch (err) {
    console.warn(`nsid ${s.nsid}: ${err instanceof Error ? err.message : String(err)}`);
    found[s.nsid] = null;
  }
  if (i % 50 === 0) console.log(`${i}/${report.shelters.length}`);
}
const file = toLocationFile(found, new Date());
writeFileSync(OUT, `${JSON.stringify(file, null, 1)}\n`);
console.log(`Wrote ${Object.keys(file.locations).length} shelters, ${file.unmatched.length} without a trusted location`);
