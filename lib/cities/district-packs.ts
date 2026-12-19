/**
 * Which 3D geography pack shows a district. Packs are built by scripts/geo and
 * loaded only when opened. The central Delhi pilot pack is the first; more are
 * added to PACKS as they are built.
 */
import { DELHI_GEO_BOUNDS } from "./delhi-bounds";
import { DISTRICTS, districtAt, type District } from "../cold/districts";

export interface GeoPack {
  id: string;
  /** Path under public/geo/. */
  asset: string;
  bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number };
}

export const PACKS: readonly GeoPack[] = [
  { id: "central", asset: "/geo/delhi", bounds: DELHI_GEO_BOUNDS },
  // scripts/geo/cities/delhi.ts DELHI_DISTRICT_PACKS (node scripts/geo/build-assets.ts delhi-east-delhi): 4.9 MB.
  { id: "east-delhi", asset: "/geo/delhi-east-delhi", bounds: { minLat: 28.576, maxLat: 28.674, minLon: 77.235, maxLon: 77.342 } },
];

/** Share of the district (sampled on a grid) inside the pack's bounds. */
export function coverage(d: District, pack: GeoPack): number {
  const lats = d.rings.flat().map(([, lat]) => lat);
  const lons = d.rings.flat().map(([lon]) => lon);
  const [a, b, c, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  let inside = 0;
  let total = 0;
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
    const p = { lat: a + ((b - a) * i) / 24, lon: c + ((e - c) * j) / 24 };
    if (districtAt(p).id !== d.id) continue;
    total++;
    const k = pack.bounds;
    if (p.lat >= k.minLat && p.lat <= k.maxLat && p.lon >= k.minLon && p.lon <= k.maxLon) inside++;
  }
  return total ? inside / total : 0;
}

/** The pack that shows most of the district, if it shows at least a fifth of it. */
export function packFor(districtId: string): GeoPack | null {
  const d = DISTRICTS_BY_ID.get(districtId);
  if (!d) return null;
  const best = PACKS.map((p) => ({ p, c: coverage(d, p) })).sort((x, y) => y.c - x.c)[0];
  return best && best.c >= 0.2 ? best.p : null;
}

const DISTRICTS_BY_ID = new Map(DISTRICTS.map((d) => [d.id, d]));
