/**
 * Downloads Delhi's revenue district boundaries once from OpenStreetMap and
 * writes data/delhi-districts.json (simplified rings, centroids, source, date,
 * ODbL credit). Used by lib/cold for district cold forecasts and shelter counts.
 *
 *   node scripts/delhi/fetch-districts.ts
 *
 * The raw response is cached in .cache/delhi/ (git-ignored); delete it to refresh.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { districtsQuery, toDistrictFile } from "./lib/districts.ts";

const CACHE_DIR = join(process.cwd(), ".cache/delhi");
const CACHE_FILE = join(CACHE_DIR, "districts-overpass.json");
const OUT_FILE = join(process.cwd(), "data/delhi-districts.json");
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const UA = "clearair-geo-extract/1.0 (one-time offline extract)";

async function download(): Promise<unknown> {
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "user-agent": UA, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: districtsQuery() }),
        signal: AbortSignal.timeout(180_000),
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
  console.log("Downloading Delhi district boundaries from Overpass…");
  writeFileSync(CACHE_FILE, JSON.stringify(await download()));
}
const raw = JSON.parse(readFileSync(CACHE_FILE, "utf8")) as { elements?: Parameters<typeof toDistrictFile>[0] };
const file = toDistrictFile(raw.elements ?? [], statSync(CACHE_FILE).mtime);
if (file.districts.length < 11) throw new Error(`Only ${file.districts.length} districts parsed; check the cached response`);
writeFileSync(OUT_FILE, `${JSON.stringify(file)}\n`);
console.log(`Wrote ${file.districts.length} districts to data/delhi-districts.json`);
