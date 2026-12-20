import gate from "../../data/delhi-india-gate.json";
import { LANDMARK_NAMES } from "../plan/copy";
import { DISTRICTS } from "../cold/districts";
import type { GeoPoint } from "../../types/api";

// District meshes use metres, with +x east, +z south. Paths are flat x,z pairs.
export type Road = [rank: number, name: string, path: number[]];
export type StreetPack = {
  id: string;
  origin: GeoPoint;
  date: string;
  attribution: string;
  roads: Road[];
  buildings: [height: number, path: number[]][];
  green: number[][];
  water: number[][];
  rail: number[][];
};
export type Focus = { x: number; z: number; angle: number; length: number; name: string; rank: number; monument?: boolean };
export function districtFile(id: string) {
  if (!DISTRICTS.some((d) => d.id === id)) throw new Error("Unknown district");
  return "/geo/streets/" + id + ".bin";
}
export function localPoint(p: GeoPoint, pack: StreetPack): [number, number] {
  const o = pack.origin;
  return [(p.lon - o.lon) * 111320 * Math.cos((o.lat * Math.PI) / 180), (o.lat - p.lat) * 110574];
}
/** Inverse of localPoint, for moving a view between packs with different origins. */
export function streetLocation([x, z]: [number, number], pack: StreetPack): GeoPoint {
  const { lat, lon } = pack.origin;
  return { lat: lat - z / 110574, lon: lon + x / (111320 * Math.cos(lat * Math.PI / 180)) };
}
export { seedRandom } from "./random";
export function streetWidth(rank: number) {
  return [15, 12, 10, 7, 4][rank] ?? 6;
}
export function intersects(path: number[], x: number, z: number, r: number) {
  let left = true,
    right = true,
    top = true,
    bottom = true;
  for (let i = 0; i < path.length; i += 2) {
    left &&= path[i] < x - r;
    right &&= path[i] > x + r;
    top &&= path[i + 1] < z - r;
    bottom &&= path[i + 1] > z + r;
    if (!left && !right && !top && !bottom) return true;
  }
  return false;
}
// Pick a named stretch with a long sight line and nearby mapped frontages.
// A place or a map tap uses the closest street, independent of district density.
export function streetFocus(pack: StreetPack, at?: [number, number], roadName?: string): Focus {
  const counts = new Map<string, number>();
  const bin = (x: number, z: number) => Math.round(x / 180) + "," + Math.round(z / 180);
  if (!at)
    for (const [, p] of pack.buildings) {
      const key = bin(p[0], p[1]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  let best = -Infinity,
    focus: Focus | undefined;
  for (const [rank, name, line] of pack.roads) {
    if (roadName && name !== roadName) continue;
    for (let i = 2; i < line.length; i += 2) {
      const ax = line[i - 2],
        az = line[i - 1],
        dx = line[i] - ax,
        dz = line[i + 1] - az;
      const length = Math.hypot(dx, dz);
      if (!length) continue;
      const t = at ? Math.max(0, Math.min(1, ((at[0] - ax) * dx + (at[1] - az) * dz) / (length * length))) : 0.5;
      const x = ax + t * dx,
        z = az + t * dz;
      const score = at
        ? -Math.hypot(x - at[0], z - at[1])
        : (name ? 150 : 0) +
          (rank === 2 ? 36 : rank === 1 ? 25 : rank === 3 ? 15 : 0) +
          Math.min(length, 110) +
          Math.min(counts.get(bin(x, z)) ?? 0, 45) * 1.8 -
          Math.hypot(x, z) * 0.006;
      if (score > best) {
        best = score;
        focus = { x, z, name, rank, angle: Math.atan2(dz, dx), length };
      }
    }
  }
  if (!focus) throw new Error("No mapped roads");
  return focus;
}

export function gateFocus(pack: StreetPack): Focus | null {
  if (pack.id !== "new-delhi") return null;
  const [x, z] = localPoint(gate, pack);
  return { x, z, name: LANDMARK_NAMES[1], angle: 0.05, length: 120, rank: 4, monument: true };
}
