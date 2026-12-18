/** Route sampling: evenly spaced points along a polyline, each standing for a stretch of the route. */
import type { GeoPoint } from "../../types/api";
import { distanceKm } from "../geo";

export interface RouteSample {
  at: GeoPoint;
  /** Distance from the start of the polyline. */
  alongKm: number;
  /** Length of route this point stands for (half the gap to each neighbour). */
  weightKm: number;
}

const dedupe = (path: readonly GeoPoint[]) => path.filter((p, i) => i === 0 || p.lat !== path[i - 1].lat || p.lon !== path[i - 1].lon);

export function pathLengthKm(path: readonly GeoPoint[]): number {
  let km = 0;
  for (let i = 1; i < path.length; i++) km += distanceKm(path[i - 1], path[i]);
  return km;
}

const lerp = (a: GeoPoint, b: GeoPoint, t: number): GeoPoint => ({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });

/** A point every `spacingM` metres from the start, plus the end point. */
export function samplePolyline(path: readonly GeoPoint[], spacingM: number): RouteSample[] {
  if (path.length === 0) throw new Error("empty path");
  const pts = dedupe(path);
  const total = pathLengthKm(pts);
  if (pts.length === 1 || total === 0) return [{ at: pts[0], alongKm: 0, weightKm: 0 }];

  const step = spacingM / 1000;
  const marks: number[] = [];
  for (let d = 0; d < total - 1e-9; d += step) marks.push(d);
  marks.push(total);

  const at: GeoPoint[] = [];
  let seg = 0;
  let segStart = 0;
  for (const d of marks) {
    let segLen = distanceKm(pts[seg], pts[seg + 1]);
    while (d > segStart + segLen && seg < pts.length - 2) {
      segStart += segLen;
      seg += 1;
      segLen = distanceKm(pts[seg], pts[seg + 1]);
    }
    const t = segLen > 0 ? Math.min(1, Math.max(0, (d - segStart) / segLen)) : 0;
    at.push(d === total ? pts[pts.length - 1] : d === 0 ? pts[0] : lerp(pts[seg], pts[seg + 1], t));
  }

  return marks.map((d, i) => {
    const before = i > 0 ? (d - marks[i - 1]) / 2 : 0;
    const after = i < marks.length - 1 ? (marks[i + 1] - d) / 2 : 0;
    return { at: at[i], alongKm: d, weightKm: before + after };
  });
}
