/** The all-Delhi overview: an SVG projection of the districts, the Yamuna and major roads. Pure. */
import type { GeoPoint } from "../../types/api";
import type { District } from "./districts";

const BOUNDS = { minLat: 28.4, maxLat: 28.9, minLon: 76.83, maxLon: 77.35 };
const K = Math.cos((28.65 * Math.PI) / 180);
export const OVERVIEW_BOX = { width: 1000, height: Math.round((1000 * (BOUNDS.maxLat - BOUNDS.minLat)) / ((BOUNDS.maxLon - BOUNDS.minLon) * K)) };

export function project(p: GeoPoint): { x: number; y: number } {
  const x = ((p.lon - BOUNDS.minLon) / (BOUNDS.maxLon - BOUNDS.minLon)) * OVERVIEW_BOX.width;
  const y = ((BOUNDS.maxLat - p.lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * OVERVIEW_BOX.height;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

/** [lon, lat] pairs → an SVG path. */
export function linePath(line: readonly (readonly [number, number])[], close = false): string {
  const pts = line.map(([lon, lat]) => project({ lat, lon }));
  return pts.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("") + (close ? "Z" : "");
}

export function districtPath(d: District): string {
  return d.rings.map((r) => linePath(r.slice(0, -1), true)).join("");
}
