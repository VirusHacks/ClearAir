import { SAMPLE_SPACING_M } from "../plan/config";

/** Never imply street-level coverage far from the planner's sampled line. */
export function nearestSample(samples: readonly XZ[], x: number, z: number) {
  let nearest = -1;
  let limit = (SAMPLE_SPACING_M / 10) ** 2;
  for (let i = 0; i < samples.length; i++) {
    const [sx, sz] = samples[i];
    const squared = (sx - x) ** 2 + (sz - z) ** 2;
    if (squared <= limit) {
      nearest = i;
      limit = squared;
    }
  }
  return nearest;
}

/** World coordinates are 10 m units. The graph is for visual previews, never directions. */
export type XZ = [number, number];
export interface Waypoint {
  x: number;
  z: number;
  name: string;
  flags: number;
  metro?: boolean;
}
interface Edge {
  to: number;
  name: number;
  flags: number;
  reverse: boolean;
  length: number;
}
interface Node {
  x: number;
  z: number;
  links: Edge[];
}
interface Graph {
  nodes: Node[];
  names: string[];
}
const distance = (a: Node | Waypoint, b: Node | Waypoint) => Math.hypot(a.x - b.x, a.z - b.z);

export function graphFrom({
  xz,
  edges,
  names,
  scale = 1,
}: {
  xz: ArrayLike<number>;
  edges: ArrayLike<number>;
  names: string[];
  scale?: number;
}): Graph {
  const nodes: Node[] = Array.from({ length: xz.length / 2 }, (_, i) => ({ x: xz[i * 2] * scale, z: xz[i * 2 + 1] * scale, links: [] }));
  for (let i = 0; i < edges.length; i += 4) {
    const a = edges[i],
      b = edges[i + 1],
      name = edges[i + 2],
      flags = edges[i + 3];
    const length = distance(nodes[a], nodes[b]);
    nodes[a].links.push({ to: b, name, flags, length, reverse: false });
    nodes[b].links.push({ to: a, name, flags, length, reverse: !!(flags & 1) });
  }
  return { nodes, names };
}

/** A* over OSM node IDs. Grade-separated crossings never become junctions. */
export function streetPath({ nodes, names }: Graph, from: XZ, to: XZ, walking: boolean): Waypoint[] | null {
  function nearest([x, z]: XZ) {
    let best = -1,
      min = 40;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i],
        d = Math.hypot(n.x - x, n.z - z);
      if (d < min && (!walking || !n.links.length || n.links.some((e) => !(e.flags & 2)))) {
        best = i;
        min = d;
      }
    }
    return best;
  }
  const start = nearest(from),
    end = nearest(to);
  if (start < 0 || end < 0) return null;
  const cost = new Float64Array(nodes.length).fill(Infinity);
  const score = new Float64Array(nodes.length).fill(Infinity);
  const prev = new Map<number, { id: number; edge: Edge }>();
  const open = new Set([start]);
  cost[start] = score[start] = 0;
  while (open.size) {
    let id = -1;
    for (const v of open) if (id < 0 || score[v] < score[id]) id = v;
    if (id === end) {
      const path: Waypoint[] = [];
      for (;;) {
        const step = prev.get(id);
        const { x, z } = nodes[id];
        path.push({
          x,
          z,
          name: step ? names[step.edge.name] : (path.at(-1)?.name ?? ""),
          flags: step?.edge.flags ?? path.at(-1)?.flags ?? 0,
        });
        if (!step) break;
        id = step.id;
      }
      return path.reverse();
    }
    open.delete(id);
    for (const e of nodes[id].links) {
      if (walking ? e.flags & 2 : e.reverse) continue;
      const next = cost[id] + e.length;
      if (next >= cost[e.to]) continue;
      cost[e.to] = next;
      score[e.to] = next + distance(nodes[e.to], nodes[end]);
      prev.set(e.to, { id, edge: e });
      open.add(e.to);
    }
  }
  return null;
}

export interface Track {
  points: Waypoint[];
  offsets: number[];
  length: number;
}
export function buildTrack(path: Waypoint[]): Track {
  const points: Waypoint[] = [],
    offsets: number[] = [];
  let length = 0;
  for (const p of path) {
    const d = points.length ? distance(points[points.length - 1], p) : 0;
    if (points.length && d < 0.001) continue;
    length += d;
    points.push(p);
    offsets.push(length);
  }
  return { points, offsets, length };
}

export function trackAt(track: Track, s: number) {
  const { points, offsets, length } = track;
  s = Math.max(0, Math.min(length, s));
  let lo = 0,
    hi = points.length - 1;
  while (hi - lo > 1) {
    const i = (hi + lo) >> 1;
    if (offsets[i] <= s) lo = i;
    else hi = i;
  }
  const a = points[lo],
    b = points[hi];
  const k = (s - offsets[lo]) / (offsets[hi] - offsets[lo] || 1);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, name: b.name, flags: b.flags, metro: b.metro, k };
}

/** Only the segment arriving at the second station is an overview flight. */
export function joinMetro(first: Waypoint[], last: Waypoint[], name: string): Track {
  return buildTrack([...first, { ...last[0], name, metro: true }, ...last.slice(1)]);
}

/** A centred chord anticipates turns. At a hairpin use the outgoing tangent. */
export function headingAt(track: Track, s: number, radius: number): XZ {
  const a = trackAt(track, s - radius),
    b = trackAt(track, s + radius);
  let dx = b.x - a.x,
    dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 0.001) {
    const mid = trackAt(track, s);
    dx = b.x - mid.x;
    dz = b.z - mid.z;
  }
  const len = Math.hypot(dx, dz);
  return len ? [dx / len, dz / len] : [0, -1];
}

/** Cull by edge bounds, once per 200 m cell rather than on every animation frame. */
export function insetRoads({ nodes }: Graph, x: number, z: number) {
  let d = "";
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    for (const link of a.links) {
      if (link.to <= i) continue;
      const b = nodes[link.to];
      if (Math.min(a.x, b.x) > x + 70 || Math.max(a.x, b.x) < x - 70 || Math.min(a.z, b.z) > z + 70 || Math.max(a.z, b.z) < z - 70)
        continue;
      d += "M" + a.x + " " + a.z + "L" + b.x + " " + b.z;
    }
  }
  return d;
}
