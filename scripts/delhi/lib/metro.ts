/**
 * Delhi metro stations from OpenStreetMap: the Overpass query, and the pure
 * parsing that turns its elements into one point per station. Kept
 * dependency-free so Node can run scripts/delhi/fetch-metro.ts directly.
 */

/** Same box as DELHI.bbox in lib/live-data/city.ts (a test keeps them equal). */
export const DELHI_METRO_BBOX = { minLat: 28.4, maxLat: 28.9, minLon: 76.83, maxLon: 77.35 } as const;

export interface MetroStation {
  name: string;
  lat: number;
  lon: number;
}

export interface MetroFile {
  source: string;
  attribution: string;
  license: string;
  downloadedAt: string;
  bbox: typeof DELHI_METRO_BBOX;
  stations: MetroStation[];
}

/** Elements of one station closer than this, with the same name, are one station. */
const MERGE_KM = 0.5;

export function metroQuery(): string {
  const b = DELHI_METRO_BBOX;
  const box = `(${b.minLat},${b.minLon},${b.maxLat},${b.maxLon})`;
  return `[out:json][timeout:90];
(
  nwr["railway"="station"]["station"="subway"]${box};
  nwr["public_transport"="station"]["subway"="yes"]${box};
  nwr["railway"="station"]["network"~"Delhi Metro"]${box};
);
out center tags;`;
}

export interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const inBox = (p: { lat: number; lon: number }) =>
  p.lat >= DELHI_METRO_BBOX.minLat && p.lat <= DELHI_METRO_BBOX.maxLat && p.lon >= DELHI_METRO_BBOX.minLon && p.lon <= DELHI_METRO_BBOX.maxLon;

const round5 = (v: number) => Math.round(v * 1e5) / 1e5;

/** One point per named, open metro station inside the box, sorted by name. */
export function parseMetroStations(elements: readonly OsmElement[]): MetroStation[] {
  const groups: { name: string; points: { lat: number; lon: number }[] }[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = (tags.name ?? tags["name:en"] ?? "").trim();
    if (!name) continue;
    if (tags.construction || tags.disused || tags.abandoned || tags.railway === "construction" || tags.railway === "proposed") continue;
    const at = el.lat !== undefined && el.lon !== undefined ? { lat: el.lat, lon: el.lon } : el.center;
    if (!at || !inBox(at)) continue;
    const group = groups.find((g) => g.name === name && km(g.points[0], at) < MERGE_KM);
    if (group) group.points.push(at);
    else groups.push({ name, points: [at] });
  }
  return groups
    .map((g) => ({
      name: g.name,
      lat: round5(g.points.reduce((s, p) => s + p.lat, 0) / g.points.length),
      lon: round5(g.points.reduce((s, p) => s + p.lon, 0) / g.points.length),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.lat - b.lat);
}

export function toMetroFile(stations: MetroStation[], downloadedAt: Date): MetroFile {
  return {
    source: "OpenStreetMap, via the Overpass API (railway=station, station=subway)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    license: "ODbL-1.0 (https://opendatacommons.org/licenses/odbl/)",
    downloadedAt: downloadedAt.toISOString(),
    bbox: DELHI_METRO_BBOX,
    stations,
  };
}
