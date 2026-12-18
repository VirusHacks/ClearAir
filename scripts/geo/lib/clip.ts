/** Cuts OSM ways to a box, so lines that run past a city's edge stop at the edge. */
import type { OsmElement, OsmPoint } from "./osm.ts";

interface Box {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

/** Liang–Barsky: the part of segment a→b inside the box, as [t0, t1], or null. */
function clipSegment(a: OsmPoint, b: OsmPoint, box: Box): [number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dLat = b.lat - a.lat;
  const dLon = b.lon - a.lon;
  const edges: [number, number][] = [
    [-dLon, a.lon - box.minLon],
    [dLon, box.maxLon - a.lon],
    [-dLat, a.lat - box.minLat],
    [dLat, box.maxLat - a.lat],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return [t0, t1];
}

const lerp = (a: OsmPoint, b: OsmPoint, t: number): OsmPoint => (t === 0 ? a : t === 1 ? b : { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });

/** Ways become one way per stretch inside the box (same id and tags); other elements pass through. */
export function clipWaysToBounds(elements: readonly OsmElement[], box: Box): OsmElement[] {
  const out: OsmElement[] = [];
  for (const e of elements) {
    if (e.type !== "way") {
      out.push(e);
      continue;
    }
    const pts = (e.geometry ?? []).filter((p): p is OsmPoint => p !== null);
    const inside = (p: OsmPoint) => p.lat >= box.minLat && p.lat <= box.maxLat && p.lon >= box.minLon && p.lon <= box.maxLon;
    if (pts.every(inside)) {
      out.push(e);
      continue;
    }
    const pieces: OsmPoint[][] = [];
    let cur: OsmPoint[] = [];
    for (let i = 1; i < pts.length; i++) {
      const c = clipSegment(pts[i - 1], pts[i], box);
      if (!c) {
        if (cur.length >= 2) pieces.push(cur);
        cur = [];
        continue;
      }
      const a = lerp(pts[i - 1], pts[i], c[0]);
      const b = lerp(pts[i - 1], pts[i], c[1]);
      if (cur.length === 0) cur.push(a);
      cur.push(b);
      if (c[1] < 1) {
        pieces.push(cur);
        cur = [];
      }
    }
    if (cur.length >= 2) pieces.push(cur);
    for (const p of pieces) out.push({ ...e, geometry: p });
  }
  return out;
}
