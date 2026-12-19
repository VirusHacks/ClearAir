/**
 * The all-Delhi overview base: the Yamuna and motorways/trunk roads from
 * OpenStreetMap, simplified to a few kilobytes → data/delhi-overview.json.
 * Cached in .cache/delhi/overview-overpass.json; delete it to refresh.
 *
 *   node scripts/delhi/fetch-overview.ts
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { simplify, type Position } from "./lib/districts.ts";

const CACHE = join(process.cwd(), ".cache/delhi/overview-overpass.json");
const OUT = join(process.cwd(), "data/delhi-overview.json");
const QUERY = `[out:json][timeout:180];(way["waterway"="river"]["name"~"Yamuna|यमुना"](28.4,76.83,28.9,77.35);way["highway"~"^(motorway|trunk)$"](28.4,76.83,28.9,77.35););out geom;`;

if (!existsSync(CACHE)) {
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "user-agent": "clearair-geo-extract/1.0 (one-time offline extract)", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  writeFileSync(CACHE, await res.text());
}
const raw = JSON.parse(readFileSync(CACHE, "utf8")) as { elements: { tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }[] };
const line = (g: { lat: number; lon: number }[]) => simplify(g.map((p): Position => [p.lon, p.lat]), 0.0012);
const river = raw.elements.filter((e) => e.tags?.waterway === "river" && e.geometry).map((e) => line(e.geometry!));
const roads = raw.elements.filter((e) => e.tags?.highway && e.geometry && e.geometry.length > 3).map((e) => line(e.geometry!)).filter((l) => l.length > 1);
writeFileSync(OUT, `${JSON.stringify({ source: "OpenStreetMap (Overpass API)", attribution: "© OpenStreetMap contributors (ODbL)", downloadedAt: statSync(CACHE).mtime.toISOString().slice(0, 10), river, roads })}\n`);
console.log(`Wrote ${river.length} river and ${roads.length} road lines (${(statSync(OUT).size / 1024).toFixed(0)} KB)`);
