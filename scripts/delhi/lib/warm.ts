/**
 * Warm public places in Delhi from OpenStreetMap: 24-hour or emergency
 * hospitals, metro and railway stations, and gurdwaras. Never presented as a
 * shelter: "public place, check opening hours". Dependency-free for Node.
 */
import { DELHI_METRO_BBOX as B } from "./metro.ts";

export type WarmKind = "hospital" | "metro" | "railway" | "gurdwara";
export interface WarmPlace {
  id: string;
  kind: WarmKind;
  name: string;
  lat: number;
  lon: number;
  hours: string | null;
}
export interface WarmFile {
  source: string;
  attribution: string;
  license: string;
  downloadedAt: string;
  places: WarmPlace[];
}
interface Element {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export function warmQuery(): string {
  const box = `(${B.minLat},${B.minLon},${B.maxLat},${B.maxLon})`;
  return `[out:json][timeout:180];
(
  nwr["amenity"="hospital"]["emergency"="yes"]${box};
  nwr["amenity"="hospital"]["opening_hours"="24/7"]${box};
  node["railway"="station"]${box};
  nwr["amenity"="place_of_worship"]["religion"="sikh"]${box};
);
out center tags;`;
}

function kind(t: Record<string, string>): WarmKind | null {
  if (t.amenity === "hospital") return t.emergency === "yes" || t.opening_hours === "24/7" ? "hospital" : null;
  if (t.amenity === "place_of_worship") return t.religion === "sikh" ? "gurdwara" : null;
  if (t.railway === "station") return ["subway", "light_rail", "monorail"].includes(t.station ?? "") || t.subway === "yes" ? "metro" : "railway";
  return null;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** Same name within about 150 m: one place. */
const NEAR_DEG = 0.0015;

export function parseWarmPlaces(elements: Element[]): WarmPlace[] {
  const out: WarmPlace[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    const k = kind(t);
    const lat = e.lat ?? e.center?.lat;
    const lon = e.lon ?? e.center?.lon;
    const name = t["name:en"] ?? t.name;
    if (!k || !name || lat === undefined || lon === undefined) continue;
    if (out.some((p) => p.kind === k && p.name === name && Math.abs(p.lat - lat) < NEAR_DEG && Math.abs(p.lon - lon) < NEAR_DEG)) continue;
    out.push({ id: `${e.type}/${e.id}`, kind: k, name, lat: r3(lat), lon: r3(lon), hours: t.opening_hours ?? null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
}

export function toWarmFile(places: WarmPlace[], downloadedAt: Date): WarmFile {
  return {
    source: "OpenStreetMap (Overpass API)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    license: "ODbL-1.0",
    downloadedAt: downloadedAt.toISOString().slice(0, 10),
    places,
  };
}
