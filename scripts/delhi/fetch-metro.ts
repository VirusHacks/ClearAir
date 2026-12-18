/**
 * Downloads Delhi metro stations once from OpenStreetMap (Overpass API) and
 * writes data/delhi-metro.json: one point per station, with the source, the
 * download date and the ODbL credit. Used by lib/plan for the "take the
 * metro" action (a station within 1 km of both ends of a trip).
 *
 *   node scripts/delhi/fetch-metro.ts
 *
 * The raw response is cached in .cache/delhi/ (git-ignored), so re-running
 * never hits Overpass again; delete the cache file to refresh.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { metroQuery, parseMetroStations, toMetroFile } from "./lib/metro.ts";

const CACHE_DIR = join(process.cwd(), ".cache/delhi");
const CACHE_FILE = join(CACHE_DIR, "metro-overpass.json");
const OUT_FILE = join(process.cwd(), "data/delhi-metro.json");

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const UA = "clearair-geo-extract/1.0 (one-time offline extract)";

async function download(): Promise<unknown> {
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: metroQuery() }),
        signal: AbortSignal.timeout(120_000),
      });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith("{")) return JSON.parse(text);
      console.warn(`${new URL(endpoint).host}: HTTP ${res.status}`);
    } catch (err) {
      console.warn(`${new URL(endpoint).host}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  throw new Error("Every Overpass endpoint failed; try again later");
}

mkdirSync(CACHE_DIR, { recursive: true });
if (!existsSync(CACHE_FILE)) {
  console.log("Downloading Delhi metro stations from Overpass…");
  writeFileSync(CACHE_FILE, JSON.stringify(await download()));
}
const raw = JSON.parse(readFileSync(CACHE_FILE, "utf8")) as { elements?: unknown[] };
const stations = parseMetroStations((raw.elements ?? []) as Parameters<typeof parseMetroStations>[0]);
if (stations.length === 0) throw new Error("No metro stations parsed; check the cached response");
// The download date is when the cache was filled, not when this script last ran.
writeFileSync(OUT_FILE, `${JSON.stringify(toMetroFile(stations, statSync(CACHE_FILE).mtime), null, 2)}\n`);
console.log(`Wrote ${stations.length} stations to data/delhi-metro.json`);
