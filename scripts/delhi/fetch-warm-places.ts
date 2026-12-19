/**
 * Downloads warm public places (24-hour or emergency hospitals, metro and
 * railway stations, gurdwaras) once from OpenStreetMap and writes
 * data/delhi-warm-places.json. Cached in .cache/delhi/; delete to refresh.
 *
 *   node scripts/delhi/fetch-warm-places.ts
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseWarmPlaces, toWarmFile, warmQuery } from "./lib/warm.ts";

const CACHE_DIR = join(process.cwd(), ".cache/delhi");
const CACHE_FILE = join(CACHE_DIR, "warm-overpass.json");
const OUT_FILE = join(process.cwd(), "data/delhi-warm-places.json");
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
        body: new URLSearchParams({ data: warmQuery() }),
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
  console.log("Downloading warm public places from Overpass…");
  writeFileSync(CACHE_FILE, JSON.stringify(await download()));
}
const raw = JSON.parse(readFileSync(CACHE_FILE, "utf8")) as { elements?: Parameters<typeof parseWarmPlaces>[0] };
const places = parseWarmPlaces(raw.elements ?? []);
if (places.length === 0) throw new Error("No warm places parsed; check the cached response");
writeFileSync(OUT_FILE, `${JSON.stringify(toWarmFile(places, statSync(CACHE_FILE).mtime))}\n`);
const counts = places.reduce<Record<string, number>>((c, p) => ({ ...c, [p.kind]: (c[p.kind] ?? 0) + 1 }), {});
console.log(`Wrote ${places.length} places to data/delhi-warm-places.json`, counts);
