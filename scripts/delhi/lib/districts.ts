/**
 * Delhi's revenue districts from OpenStreetMap: the Overpass query and the
 * pure conversion into simplified rings with centroids. Dependency-free so
 * Node can run scripts/delhi/fetch-districts.ts directly.
 */

/** [lon, lat], GeoJSON order. */
export type Position = [number, number];

interface Member {
  type: string;
  role?: string;
  geometry?: { lat: number; lon: number }[];
}
interface Relation {
  type: string;
  id: number;
  tags?: Record<string, string>;
  members?: Member[];
}

export interface DistrictFile {
  source: string;
  attribution: string;
  license: string;
  downloadedAt: string;
  districts: { id: string; name: string; centroid: { lat: number; lon: number }; rings: Position[][] }[];
}

export function districtsQuery(): string {
  return `[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="4"]["name:en"="Delhi"]->.d;
relation["boundary"="administrative"]["admin_level"="5"](area.d);
out geom;`;
}

const same = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

/** Join outer ways end to end (reversing where needed) into closed rings. */
export function assembleRings(members: Member[]): Position[][] {
  const pieces = members
    .filter((m) => m.type === "way" && (m.role ?? "outer") === "outer" && m.geometry?.length)
    .map((m) => m.geometry!.map((g): Position => [g.lon, g.lat]));
  const rings: Position[][] = [];
  while (pieces.length) {
    const ring = pieces.shift()!;
    let grew = true;
    while (!same(ring[0], ring.at(-1)!) && grew) {
      grew = false;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        const end = ring.at(-1)!;
        if (same(p[0], end)) ring.push(...p.slice(1));
        else if (same(p.at(-1)!, end)) ring.push(...p.slice(0, -1).reverse());
        else continue;
        pieces.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (!same(ring[0], ring.at(-1)!)) ring.push(ring[0]);
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

function dp(points: Position[], tolerance: number): Position[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)!];
  let index = 0;
  let max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const d = len === 0 ? Math.hypot(x - a[0], y - a[1]) : Math.abs(dy * x - dx * y + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > max) [max, index] = [d, i];
  }
  if (max <= tolerance) return [a, b];
  return [...dp(points.slice(0, index + 1), tolerance).slice(0, -1), ...dp(points.slice(index), tolerance)];
}

/** Douglas–Peucker, loosened until the ring has at most 200 points. */
export function simplify(ring: Position[], tolerance: number): Position[] {
  let t = tolerance;
  let out = dp(ring, t);
  while (out.length > 200) out = dp(ring, (t *= 1.5));
  return out.map(([x, y]): Position => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5]);
}

/** Area-weighted centroid of the largest ring. */
function centroid(rings: Position[][]) {
  let best = { area: 0, lon: 0, lat: 0 };
  for (const r of rings) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < r.length - 1; i++) {
      const f = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
      a += f;
      cx += (r[i][0] + r[i + 1][0]) * f;
      cy += (r[i][1] + r[i + 1][1]) * f;
    }
    if (Math.abs(a) > Math.abs(best.area)) best = { area: a, lon: cx / (3 * a), lat: cy / (3 * a) };
  }
  return { lat: Math.round(best.lat * 1000) / 1000, lon: Math.round(best.lon * 1000) / 1000 };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function toDistrictFile(elements: Relation[], downloadedAt: Date): DistrictFile {
  const districts = elements
    .filter((e) => e.type === "relation")
    .map((e) => {
      const name = e.tags?.["name:en"] ?? e.tags?.name ?? String(e.id);
      // About 50 m at Delhi's latitude.
      const rings = assembleRings(e.members ?? []).map((r) => simplify(r, 0.0005));
      return { id: slug(name), name, centroid: centroid(rings), rings };
    })
    .filter((d) => d.rings.length)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    source: "OpenStreetMap (Overpass API)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    license: "ODbL-1.0",
    downloadedAt: downloadedAt.toISOString().slice(0, 10),
    districts,
  };
}
