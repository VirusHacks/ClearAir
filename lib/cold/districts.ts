/** Delhi's revenue districts (data/delhi-districts.json, from OpenStreetMap). */
import file from "../../data/delhi-districts.json";
import type { GeoPoint } from "../../types/api";

export interface District {
  id: string;
  name: string;
  centroid: GeoPoint;
  /** [lon, lat] rings. */
  rings: [number, number][][];
}

export const DISTRICTS: readonly District[] = file.districts as District[];
export const DISTRICT_SOURCE = { source: file.source, attribution: file.attribution, downloadedAt: file.downloadedAt };

function inRing(ring: [number, number][], lon: number, lat: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The district containing the point, or the one with the nearest centre (borders and gaps). */
export function districtAt(p: GeoPoint): District {
  const hit = DISTRICTS.find((d) => d.rings.some((r) => inRing(r, p.lon, p.lat)));
  if (hit) return hit;
  const k = Math.cos((p.lat * Math.PI) / 180);
  return DISTRICTS.reduce((best, d) =>
    Math.hypot((d.centroid.lon - p.lon) * k, d.centroid.lat - p.lat) < Math.hypot((best.centroid.lon - p.lon) * k, best.centroid.lat - p.lat) ? d : best,
  );
}
