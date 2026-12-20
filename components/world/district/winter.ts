import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { seedRandom } from "@/lib/cities/random";
import type { ShelterSection } from "@/lib/cold/dusib";
import type { Wind } from "./weather";

/**
 * Winter life for a district street scene: traffic and people moving along the
 * mapped streets, drifting mist and smog, and every located DUSIB shelter built
 * where DUSIB's map puts it, with a light beacon and a brazier out front.
 * Movement is simulated on the real street geometry; it is not tracking data.
 */

// ─── Paths ────────────────────────────────────────────────────────────────
type Path = { pts: number[]; cum: number[]; len: number };
function makePath(pts: number[]): Path | null {
  const cum = [0];
  for (let i = 2; i < pts.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  const len = cum[cum.length - 1];
  return len > 1 ? { pts, cum, len } : null;
}
const at = { x: 0, z: 0, a: 0 };
function sample(p: Path, s: number) {
  let lo = 0,
    hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const k = (s - p.cum[lo]) / Math.max(1e-6, p.cum[hi] - p.cum[lo]);
  const ax = p.pts[lo * 2],
    az = p.pts[lo * 2 + 1],
    bx = p.pts[hi * 2],
    bz = p.pts[hi * 2 + 1];
  at.x = ax + (bx - ax) * k;
  at.z = az + (bz - az) * k;
  at.a = Math.atan2(bz - az, bx - ax);
  return at;
}

/** Joins OSM ways that meet end to end and run on in roughly the same direction. */
export function chainWays(lines: number[][]): number[][] {
  const key = (x: number, z: number) => Math.round(x) + ":" + Math.round(z);
  const ends = new Map<string, number[]>();
  lines.forEach((l, i) => {
    for (const k of [key(l[0], l[1]), key(l[l.length - 2], l[l.length - 1])]) ends.set(k, [...(ends.get(k) ?? []), i]);
  });
  const used = new Set<number>();
  const extend = (pts: number[]) => {
    for (;;) {
      const n = pts.length;
      const k = key(pts[n - 2], pts[n - 1]);
      const heading = Math.atan2(pts[n - 1] - pts[n - 3], pts[n - 2] - pts[n - 4]);
      let best = -1,
        turn = 0.65,
        flip = false;
      for (const j of ends.get(k) ?? []) {
        if (used.has(j)) continue;
        const l = lines[j];
        const forward = key(l[0], l[1]) === k;
        const next = forward ? Math.atan2(l[3] - l[1], l[2] - l[0]) : Math.atan2(l[l.length - 3] - l[l.length - 1], l[l.length - 4] - l[l.length - 2]);
        const d = Math.abs(Math.atan2(Math.sin(next - heading), Math.cos(next - heading)));
        if (d < turn) {
          turn = d;
          best = j;
          flip = !forward;
        }
      }
      if (best < 0) return pts;
      used.add(best);
      const l = flip ? reverse(lines[best]) : lines[best];
      for (let i = 2; i < l.length; i++) pts.push(l[i]);
    }
  };
  const out: number[][] = [];
  lines.forEach((l, i) => {
    if (used.has(i) || l.length < 4) return;
    used.add(i);
    out.push(reverse(extend(reverse(extend([...l])))));
  });
  return out;
}
function reverse(p: number[]) {
  const r: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i], p[i + 1]);
  return r;
}
/** The line moved sideways by `d` (positive: to the left of travel, as the scene's `pos(s, t)`). */
export function offsetLine(p: number[], d: number) {
  const n = p.length / 2,
    out: number[] = [];
  for (let i = 0; i < n; i++) {
    let nx = 0,
      nz = 0;
    for (const [a, b] of [
      [i - 1, i],
      [i, i + 1],
    ]) {
      if (a < 0 || b >= n) continue;
      const dx = p[b * 2] - p[a * 2],
        dz = p[b * 2 + 1] - p[a * 2 + 1],
        l = Math.hypot(dx, dz) || 1;
      nx += -dz / l;
      nz += dx / l;
    }
    const l = Math.hypot(nx, nz) || 1;
    out.push(p[i * 2] + (nx / l) * d, p[i * 2 + 1] + (nz / l) * d);
  }
  return out;
}
/** Splits a line into the runs that come within `r` of the scene centre. */
export function clipRuns(p: number[], r: number) {
  const runs: number[][] = [];
  let run: number[] = [];
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2],
      az = p[i - 1],
      bx = p[i],
      bz = p[i + 1];
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(ax + t * dx, az + t * dz) < r) {
      if (!run.length) run.push(ax, az);
      run.push(bx, bz);
    } else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

// ─── Instanced templates ──────────────────────────────────────────────────
type Part = [s: number, y: number, t: number, l: number, h: number, w: number, colour: string];
function template(parts: Part[]) {
  if (!parts.length) return null;
  const c = new T.Color();
  return mergeGeometries(
    parts.map(([s, y, t, l, h, w, colour]) => {
      const g = new T.BoxGeometry(l, h, w).toNonIndexed();
      g.translate(s, y, t);
      c.set(colour);
      const n = g.getAttribute("position").count;
      g.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
      return g;
    }),
  );
}
const WHITE = "#ffffff";
function car(): Part[][] {
  const l = 4.2,
    w = 1.82;
  const paint: Part[] = [
    [0, 0.65, 0, l, 0.77, w, WHITE],
    [-0.18, 1.55, 0, 2.3, 0.16, w, WHITE],
  ];
  const fixed: Part[] = [
    [-0.18, 1.18, 0, 2.45, 0.64, w - 0.1, "#254253"],
    [-l / 2 - 0.05, 0.34, 0, 0.13, 0.1, w, "#34373b"],
  ];
  const lights: Part[] = [];
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) fixed.push([k * l * 0.32, 0.34, s * w * 0.45, 0.72, 0.68, 0.27, "#222731"]);
    lights.push([l / 2, 0.72, s * w * 0.34, 0.09, 0.2, 0.4, "#ffedb5"], [-l / 2, 0.7, s * w * 0.34, 0.09, 0.18, 0.4, "#d8342a"]);
  }
  return [paint, fixed, lights];
}
function bus(): Part[][] {
  const l = 9.6,
    w = 2.45;
  const paint: Part[] = [
    [0, 0.65, 0, l, 0.77, w, WHITE],
    [-0.18, 2.64, 0, l, 0.16, w, WHITE],
  ];
  for (let j = -4; j <= 4; j += 1.25) paint.push([j, 1.85, 0, 0.1, 1.52, w, WHITE]);
  const fixed: Part[] = [[-0.18, 1.8, 0, l - 0.21, 1.5, w - 0.1, "#2a4656"]];
  const lights: Part[] = [];
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) fixed.push([k * l * 0.32, 0.34, s * w * 0.45, 0.72, 0.68, 0.27, "#222731"]);
    lights.push([l / 2, 0.72, s * w * 0.34, 0.09, 0.2, 0.4, "#ffedb5"], [-l / 2, 0.7, s * w * 0.34, 0.09, 0.18, 0.4, "#d8342a"]);
  }
  return [paint, fixed, lights];
}
function auto(): Part[][] {
  const fixed: Part[] = [
    [0, 0.61, 0, 2.55, 0.78, 1.45, "#238451"],
    [-0.15, 1.28, 0, 2.08, 0.69, 1.32, "#264137"],
    [-0.15, 1.74, 0, 2.25, 0.25, 1.48, "#f9bd32"],
    [-1.2, 1.37, 0, 0.14, 0.65, 1.39, "#efae20"],
    [1.06, 0.29, 0, 0.57, 0.58, 0.23, "#232632"],
  ];
  for (const k of [-1, 1]) fixed.push([-0.8, 0.29, k * 0.68, 0.56, 0.58, 0.21, "#232632"]);
  return [[], fixed, [[1.3, 0.8, 0, 0.08, 0.2, 0.3, "#ffedb5"]]];
}
/** A scooter or motorbike with its rider: body (paint), the rest fixed, rider's jacket and helmet (tint). */
function twoWheeler(): Part[][] {
  return [
    [
      [0.1, 0.55, 0, 1.3, 0.42, 0.42, WHITE],
      [0.72, 0.85, 0, 0.22, 0.62, 0.36, WHITE],
    ],
    [
      [0.75, 0.3, 0, 0.56, 0.56, 0.12, "#1f232b"],
      [-0.62, 0.3, 0, 0.56, 0.56, 0.12, "#1f232b"],
      [-0.2, 0.84, 0, 0.8, 0.14, 0.34, "#2b2b2f"],
      [-0.05, 0.95, 0.17, 0.5, 0.2, 0.13, "#2b303b"],
      [-0.05, 0.95, -0.17, 0.5, 0.2, 0.13, "#2b303b"],
      [0.86, 1.18, 0, 0.06, 0.08, 0.6, "#3a3f47"],
      [0.84, 0.95, 0, 0.06, 0.14, 0.16, "#fff1c4"],
    ],
    [
      [-0.18, 1.42, 0, 0.34, 0.62, 0.46, WHITE],
      [-0.12, 1.92, 0, 0.32, 0.32, 0.3, WHITE],
    ],
  ];
}
/** A battery e-rickshaw: open sides, canopy, a few passengers. */
function eRickshaw(): Part[][] {
  const fixed: Part[] = [
    [0, 0.55, 0, 2.6, 0.5, 1.2, "#e6e2d6"],
    [0, 1.85, 0, 2.7, 0.1, 1.3, "#1d4f6b"],
    [1.25, 1.2, 0, 0.1, 1.25, 0.1, "#2d3138"],
    [-1.25, 1.2, 0.58, 0.08, 1.25, 0.08, "#2d3138"],
    [-1.25, 1.2, -0.58, 0.08, 1.25, 0.08, "#2d3138"],
    [1.15, 1.1, 0, 0.05, 0.5, 1.0, "#9fc4cf"],
    [0.95, 0.3, 0, 0.5, 0.5, 0.14, "#1f232b"],
  ];
  for (const k of [-1, 1]) fixed.push([-0.8, 0.3, k * 0.58, 0.5, 0.5, 0.14, "#1f232b"]);
  return [
    [[0, 0.95, 0, 2.62, 0.3, 1.22, WHITE]],
    fixed,
    [
      [0.65, 1.2, 0, 0.32, 0.55, 0.42, WHITE],
      [-0.5, 1.2, 0.3, 0.3, 0.55, 0.38, WHITE],
      [-0.5, 1.2, -0.3, 0.3, 0.55, 0.38, WHITE],
    ],
  ];
}
/** A street-food or chai cart: wheels, counter, a pot and an umbrella, with the vendor beside it. */
function cart(): Part[][] {
  return [
    [
      [0, 2.35, 0, 2.4, 0.12, 2.4, WHITE],
      [0, 2.5, 0, 1.4, 0.18, 1.4, WHITE],
    ],
    [
      [0, 0.85, 0, 1.9, 0.18, 1.0, "#8a5a36"],
      [0, 0.55, 0, 1.8, 0.45, 0.9, "#6e4a30"],
      [0.6, 0.32, 0.5, 0.56, 0.56, 0.08, "#2a2a2e"],
      [0.6, 0.32, -0.5, 0.56, 0.56, 0.08, "#2a2a2e"],
      [0, 1.6, 0, 0.06, 1.5, 0.06, "#444"],
      [0.45, 1.1, 0, 0.42, 0.36, 0.42, "#b7b1a6"],
      [-0.4, 1.02, 0.2, 0.3, 0.2, 0.3, "#d9c08b"],
      [-0.4, 1.02, -0.22, 0.3, 0.2, 0.3, "#e0a64a"],
      [0, 0.42, 1.0, 0.18, 0.84, 0.17, "#2b303b"],
      [0, 1.62, 1.0, 0.26, 0.28, 0.26, "#8d6248"],
    ],
    [[0, 1.12, 1.0, 0.34, 0.62, 0.5, WHITE]],
  ];
}

/** A person in winter clothes: jacket (paint), cap and muffler (accent), the rest fixed. */
function person(): Part[][] {
  return [
    [
      [0, 1.12, 0, 0.34, 0.62, 0.5, WHITE],
      [0, 1.06, 0.31, 0.14, 0.56, 0.13, WHITE],
      [0, 1.06, -0.31, 0.14, 0.56, 0.13, WHITE],
    ],
    [
      [0, 1.62, 0, 0.26, 0.28, 0.26, "#8d6248"],
    ],
    [
      [0, 1.82, 0, 0.3, 0.16, 0.3, WHITE],
      [0, 1.44, 0, 0.38, 0.12, 0.52, WHITE],
    ],
  ];
}

class Fleet {
  meshes: T.InstancedMesh[] = [];
  /** Parts: paint (tinted per instance), fixed colours, then lights (`glow`) or a second tint. */
  constructor(parts: Part[][], count: number, group: T.Group, glow: boolean) {
    if (!count) return;
    const [paint, fixed, third] = parts.map(template);
    const lambert = () => new T.MeshLambertMaterial({ vertexColors: true });
    const add = (g: T.BufferGeometry | null, m: T.Material) => {
      if (!g) return;
      const mesh = new T.InstancedMesh(g, m, count);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = count;
      group.add(mesh);
      this.meshes.push(mesh);
    };
    add(paint, lambert());
    add(fixed, lambert());
    add(third, glow ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : lambert());
  }
  set(i: number, m: T.Matrix4) {
    for (const mesh of this.meshes) mesh.setMatrixAt(i, m);
  }
  colour(i: number, mesh: number, c: T.Color) {
    this.meshes[mesh]?.setColorAt(i, c);
  }
  flush() {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;

    }
  }
}

function softTexture(stops: [number, string][]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, colour] of stops) g.addColorStop(k, colour);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function beamTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;
  const c = canvas.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  // An alpha map reads brightness: dark at the top fades the beam out.
  g.addColorStop(0, "#000");
  g.addColorStop(0.55, "#595959");
  g.addColorStop(1, "#fff");
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 256);
  return new T.CanvasTexture(canvas);
}
function signTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0d4f4a";
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = "#8fe0cf";
  c.lineWidth = 8;
  c.strokeRect(6, 6, 500, 116);
  c.fillStyle = "#ffffff";
  c.textAlign = "center";
  c.font = "bold 46px sans-serif";
  c.fillText("रैन बसेरा", 256, 58);
  c.font = "600 30px sans-serif";
  c.fillText("NIGHT SHELTER · 14461", 256, 100);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ─── Shelters ─────────────────────────────────────────────────────────────
export type ShelterSpot = {
  id: string;
  section: ShelterSection;
  /** Scene-local centre and the facing of the street in front. */
  x: number;
  z: number;
  angle: number;
  /** Mapped footprint the shelter occupies, when DUSIB's point falls on one. */
  mapped: boolean;
  /** Top of the structure, for the beacon and the label. */
  top: number;
  /** How far towards the street (local +t) the sign and brazier stand. */
  front: number;
};

function shelterStructure(spot: ShelterSpot, group: T.Group, night: boolean, sign: T.Texture) {
  const warm = new T.MeshLambertMaterial({ color: "#ffd9a0", emissive: "#ffb35c", emissiveIntensity: night ? 1.1 : 0.35 });
  const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, ry = spot.angle) => {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(spot.x + x, y, spot.z + z);
    mesh.rotation.y = -ry;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const u = Math.cos(spot.angle),
    v = Math.sin(spot.angle);
  const local = (s: number, t: number): [number, number] => [s * u - t * v, s * v + t * u];
  if (!spot.mapped) {
    if (spot.section === "porta-cabin") {
      for (const k of [-1, 0, 1]) {
        const [x, z] = local(k * 6.6, 0);
        add(new T.BoxGeometry(6, 2.6, 2.5), new T.MeshLambertMaterial({ color: "#eef2f2" }), x, 1.5, z);
        add(new T.BoxGeometry(6.04, 0.42, 2.54), new T.MeshLambertMaterial({ color: "#2f6fa8" }), x, 0.45, z);
        add(new T.BoxGeometry(6.1, 0.14, 2.6), new T.MeshLambertMaterial({ color: "#c9d1d3" }), x, 2.87, z);
        const [wx, wz] = local(k * 6.6, 1.27);
        add(new T.BoxGeometry(3.6, 0.7, 0.05), warm, wx, 1.75, wz);
      }
    } else if (spot.section === "building" || spot.section === "temporary") {
      add(new T.BoxGeometry(15, 6.6, 9), new T.MeshLambertMaterial({ color: "#e9c99b" }), 0, 3.3, 0);
      add(new T.BoxGeometry(15.4, 0.4, 9.4), new T.MeshLambertMaterial({ color: "#f6ecda" }), 0, 6.8, 0);
      for (const y of [1.9, 5]) {
        const [wx, wz] = local(0, 4.53);
        add(new T.BoxGeometry(12.5, 1, 0.05), warm, wx, y, wz);
      }
    } else {
      // DUSIB's pagoda tents: blue walls under a white four-sided roof.
      add(new T.BoxGeometry(13, 2.4, 9), new T.MeshLambertMaterial({ color: "#3d78b4" }), 0, 1.2, 0);
      const roof = add(new T.ConeGeometry(8.6, 3.4, 4, 1), new T.MeshLambertMaterial({ color: "#f3f1ea", flatShading: true }), 0, 4.1, 0);
      roof.geometry.rotateY(Math.PI / 4);
      roof.geometry.scale(1.18, 1, 0.86);
      const [wx, wz] = local(0, 4.53);
      add(new T.BoxGeometry(3, 1.9, 0.05), warm, wx, 0.95, wz);
    }
  }
  // The sign faces the street in front of the shelter.
  const [sx, sz] = local(0, spot.front);
  const board = add(new T.PlaneGeometry(4.6, 1.15), new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide, toneMapped: false }), sx, 3.3, sz);
  board.castShadow = false;
  for (const k of [-1, 1]) {
    const [px, pz] = local(k * 2.1, spot.front);
    add(new T.BoxGeometry(0.12, 2.8, 0.12), new T.MeshLambertMaterial({ color: "#33433f" }), px, 1.4, pz);
  }
}

// ─── The winter layer ─────────────────────────────────────────────────────
export type WinterInput = {
  lanes: { pts: number[]; bus: boolean }[];
  walks: number[][];
  /** Street-food and chai carts on the pavements: x, z and facing. */
  stalls: [number, number, number][];
  shelters: ShelterSpot[];
  night: boolean;
  mobile: boolean;
};

export function winterLife({ lanes, walks, stalls, shelters, night, mobile }: WinterInput) {
  const group = new T.Group();
  const disposables: { dispose(): void }[] = [];
  const rand = seedRandom(9137);
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    s = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2),
    c = new T.Color();

  // Traffic: vehicles on one lane share a speed, so they never run into each other. Busy streets
  // nearest the view fill first: cars, buses, autos, e-rickshaws and a stream of scooters and bikes.
  type Mover = { path: Path; s: number; base: number; speed: number; phase: number; kind: number; slot: number };
  const movers: Mover[] = [];
  const reach = (p: Path) => {
    let best = Infinity;
    for (let i = 0; i < p.pts.length; i += 2) best = Math.min(best, Math.hypot(p.pts[i], p.pts[i + 1]));
    return best;
  };
  const paths = (lanes.map((l) => ({ path: makePath(l.pts), bus: l.bus })).filter((l) => l.path && l.path.len > 24) as { path: Path; bus: boolean }[])
    .map((l) => ({ ...l, near: reach(l.path) }))
    .sort((a, b) => a.near - b.near);
  const cap = mobile ? 200 : 460;
  const counts = [0, 0, 0, 0, 0];
  for (const { path, bus: wide } of paths) {
    const speed = 5 + rand() * 4,
      phase = rand() * 6.28;
    for (let d = rand() * 12; d < path.len - 4; ) {
      if (movers.length >= cap) break;
      const r = rand();
      const kind = wide && r < 0.08 ? 1 : r < 0.38 ? 3 : r < 0.53 ? 2 : r < 0.6 ? 4 : 0;
      movers.push({ path, s: d, base: speed, speed, phase, kind, slot: counts[kind]++ });
      d += (kind === 1 ? 16 : kind === 3 ? 6 : 10) + rand() * 14;
    }
  }
  const fleets = [car(), bus(), auto(), twoWheeler(), eRickshaw()].map((parts, k) => new Fleet(parts, counts[k], group, k <= 2));
  const paints = ["#ebbc45", "#f6f4ea", "#cc4d37", "#367996", "#e0e5df", "#c9ccd1", "#2f3a48"];
  const bikes = ["#c8312b", "#1d1f24", "#e9e6dc", "#2b5aa5", "#9aa3ad", "#e0b23a"];
  const riders = ["#2c3f63", "#7b2f3a", "#3f4a4f", "#56603a", "#c08a2d", "#1f2228"];
  for (const v of movers) {
    if (v.kind === 0) fleets[0].colour(v.slot, 0, c.set(paints[Math.floor(rand() * paints.length)]));
    if (v.kind === 1) fleets[1].colour(v.slot, 0, c.set(rand() < 0.5 ? "#38a976" : "#d65b40"));
    if (v.kind === 3) {
      fleets[3].colour(v.slot, 0, c.set(bikes[Math.floor(rand() * bikes.length)]));
      fleets[3].colour(v.slot, 2, c.set(riders[Math.floor(rand() * riders.length)]));
    }
    if (v.kind === 4) {
      fleets[4].colour(v.slot, 0, c.set(rand() < 0.5 ? "#2f8a6b" : "#3d6fb0"));
      fleets[4].colour(v.slot, 2, c.set(riders[Math.floor(rand() * riders.length)]));
    }
  }
  // Headlight pools: only after dark, where they read through the mist.
  const poolTex = softTexture([
    [0, "rgba(255,226,160,0.85)"],
    [0.45, "rgba(255,206,130,0.28)"],
    [1, "rgba(255,200,120,0)"],
  ]);
  disposables.push(poolTex);
  const pools = night && movers.length ? new T.InstancedMesh(new T.PlaneGeometry(7, 11), new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), movers.length) : null;
  if (pools) {
    pools.frustumCulled = false;
    pools.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(pools);
  }

  // People in jackets, caps and mufflers on the pavements.
  type Walker = { path: Path; s: number; speed: number; dir: number; phase: number };
  const walkers: Walker[] = [];
  const wcap = mobile ? 110 : 280;
  const pavements = walks
    .map(makePath)
    .filter((p): p is Path => !!p && p.len >= 12)
    .map((path) => ({ path, near: reach(path) }))
    .sort((a, b) => a.near - b.near);
  for (const { path } of pavements) {
    for (let d = rand() * 10; d < path.len && walkers.length < wcap; d += 6 + rand() * 16)
      walkers.push({ path, s: d, speed: 1.05 + rand() * 0.55, dir: rand() < 0.5 ? 1 : -1, phase: rand() * 6.28 });
  }
  const people = new Fleet(person(), walkers.length, group, false);
  // Both legs share a mesh. Each pivots at its own hip in the walker's local frame.
  const legs = new Fleet([[], [
    [0, -0.39, 0, 0.17, 0.78, 0.16, "#2b303b"],
    [0.055, -0.76, 0, 0.28, 0.12, 0.17, "#1b2027"],
  ], []], walkers.length * 2, group, false);
  const hip = new T.Matrix4(), swing = new T.Matrix4();
  const jackets = ["#7b2f3a", "#2c3f63", "#56603a", "#c08a2d", "#5b4a6e", "#3f4a4f", "#8a5a3c", "#a33b2f"];
  const caps = ["#c94a3a", "#e2d6c3", "#2f6f6a", "#d9a43a", "#4b3f72", "#9a2e3e"];
  walkers.forEach((_, i) => {
    people.colour(i, 0, c.set(jackets[Math.floor(rand() * jackets.length)]));
    people.colour(i, 2, c.set(caps[Math.floor(rand() * caps.length)]));
  });

  // Chai and street-food carts, each with its vendor and a wisp of steam.
  const carts = new Fleet(cart(), stalls.length, group, false);
  const umbrellas = ["#c8312b", "#2b5aa5", "#e0b23a", "#2f8a6b", "#e9e6dc"];
  const steamTex = softTexture([
    [0, "rgba(255,255,255,0.8)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  disposables.push(steamTex);
  const steam: { sprite: T.Sprite; x: number; z: number; t: number }[] = [];
  stalls.forEach(([x, z, a], i) => {
    q.setFromAxisAngle(up, -a);
    m.compose(p.set(x, 0, z), q, s.setScalar(1));
    carts.set(i, m);
    carts.colour(i, 0, c.set(umbrellas[Math.floor(rand() * umbrellas.length)]));
    carts.colour(i, 2, c.set(jackets[Math.floor(rand() * jackets.length)]));
    const px = x + 0.45 * Math.cos(a),
      pz = z + 0.45 * Math.sin(a);
    for (let k = 0; k < 3; k++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: steamTex, color: "#f4f4f2", transparent: true, depthWrite: false, opacity: 0 }));
      group.add(sprite);
      steam.push({ sprite, x: px, z: pz, t: k / 3 });
    }
  });
  carts.flush();

  // Mist: soft banks low over the streets, thicker after dark.
  const mistTex = softTexture([
    [0, "rgba(255,255,255,0.9)"],
    [0.5, "rgba(255,255,255,0.35)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  disposables.push(mistTex);
  const mist: { sprite: T.Sprite; speed: number }[] = [];
  const mistMat = new T.SpriteMaterial({
    map: mistTex,
    color: night ? "#6b7d9c" : "#eef2f4",
    transparent: true,
    opacity: night ? 0.12 : 0.28,
    depthWrite: false,
  });
  for (let i = 0; i < (mobile ? 26 : 48); i++) {
    const sprite = new T.Sprite(mistMat);
    const r = 40 + rand() * 230,
      a = rand() * Math.PI * 2;
    sprite.position.set(Math.cos(a) * r, 2.5 + rand() * 12, Math.sin(a) * r);
    const size = 38 + rand() * 50;
    sprite.scale.set(size, size * 0.42, 1);
    sprite.renderOrder = 3;
    group.add(sprite);
    mist.push({ sprite, speed: 0.5 + rand() * 0.9 });
  }

  // Smog specks hanging in the cold air.
  const specks = mobile ? 700 : 1600;
  const speckPos = new Float32Array(specks * 3);
  for (let i = 0; i < specks; i++) {
    speckPos[i * 3] = (rand() - 0.5) * 340;
    speckPos[i * 3 + 1] = 0.5 + rand() * 32;
    speckPos[i * 3 + 2] = (rand() - 0.5) * 340;
  }
  const speckGeo = new T.BufferGeometry();
  speckGeo.setAttribute("position", new T.BufferAttribute(speckPos, 3));
  const smog = new T.Points(
    speckGeo,
    new T.PointsMaterial({ color: night ? "#c4cede" : "#8a7d6c", size: 1.5, sizeAttenuation: false, transparent: true, opacity: night ? 0.35 : 0.4, depthWrite: false }),
  );
  smog.frustumCulled = false;
  group.add(smog);

  // Shelters: structure, beacon, ground ring, brazier with flame, embers and smoke.
  const sign = signTexture();
  const beamTex = beamTexture();
  disposables.push(sign, beamTex);
  const beams: T.Mesh[] = [];
  const rings: T.Mesh[] = [];
  const flames: T.Mesh[] = [];
  const lights: T.PointLight[] = [];
  const nearest = [...shelters].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 3);
  const emberCount = 36;
  const embers: { pos: Float32Array; life: Float32Array; fire: [number, number]; geo: T.BufferGeometry }[] = [];
  const smokeTex = softTexture([
    [0, "rgba(255,255,255,0.7)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  disposables.push(smokeTex);
  const smoke: { sprite: T.Sprite; fire: [number, number]; t: number }[] = [];
  for (const spot of shelters) {
    shelterStructure(spot, group, night, sign);
    const fire: [number, number] = [
      spot.x + 3.8 * Math.cos(spot.angle) - (spot.front + 0.6) * Math.sin(spot.angle),
      spot.z + 3.8 * Math.sin(spot.angle) + (spot.front + 0.6) * Math.cos(spot.angle),
    ];
    const beam = new T.Mesh(
      new T.CylinderGeometry(1.6, 2.8, 80, 24, 1, true),
      new T.MeshBasicMaterial({ color: "#ff9532", alphaMap: beamTex, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
    );
    beam.position.set(spot.x, spot.top + 40, spot.z);
    beam.renderOrder = 4;
    group.add(beam);
    beams.push(beam);
    const ring = new T.Mesh(
      new T.RingGeometry(8.5, 9.6, 48),
      new T.MeshBasicMaterial({ color: "#8fe0cf", transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, 0.08, spot.z);
    group.add(ring);
    rings.push(ring);

    const [fx, fz] = fire;
    const drum = new T.Mesh(new T.CylinderGeometry(0.46, 0.4, 0.72, 12), new T.MeshLambertMaterial({ color: "#3b3431" }));
    drum.position.set(fx, 0.36, fz);
    drum.castShadow = true;
    group.add(drum);
    const flame = new T.Mesh(
      new T.ConeGeometry(0.42, 1.1, 8),
      new T.MeshBasicMaterial({ color: "#ff9a3c", transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
    );
    flame.position.set(fx, 1.2, fz);
    group.add(flame);
    flames.push(flame);
    const glow = new T.Mesh(
      new T.PlaneGeometry(9, 9),
      new T.MeshBasicMaterial({ map: poolTex, color: "#ff9a4a", transparent: true, opacity: night ? 0.9 : 0.35, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(fx, 0.05, fz);
    group.add(glow);
    if (nearest.includes(spot)) {
      const light = new T.PointLight("#ff9a4a", night ? 60 : 10, 22, 1.8);
      light.position.set(fx, 2, fz);
      group.add(light);
      lights.push(light);
    }
    const pos = new Float32Array(emberCount * 3),
      life = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) life[i] = rand();
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const points = new T.Points(geo, new T.PointsMaterial({ color: "#ffb35c", size: 0.18, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    points.frustumCulled = false;
    group.add(points);
    embers.push({ pos, life, fire, geo });
    for (let k = 0; k < 5; k++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, color: night ? "#8994a6" : "#b8b3aa", transparent: true, depthWrite: false, opacity: 0 }));
      group.add(sprite);
      smoke.push({ sprite, fire, t: k / 5 });
    }
  }

  function update(dt: number, time: number, wind: Wind = { x: 0.7, z: 0.3, speed: 1 }) {
    // Vehicles
    movers.forEach((v, i) => {
      // Each lane eases and surges together, like traffic between lights.
      v.speed = v.base * (0.65 + 0.35 * Math.sin(time * 0.32 + v.phase));
      v.s += v.speed * dt;
      if (v.s > v.path.len) v.s -= v.path.len;
      const a = sample(v.path, v.s);
      const k = Math.min(1, v.s / 5, (v.path.len - v.s) / 5);
      q.setFromAxisAngle(up, -a.a);
      p.set(a.x, 0, a.z);
      s.setScalar(Math.max(0.001, k));
      m.compose(p, q, s);
      fleets[v.kind].set(v.slot, m);
      if (pools) {
        const lead = v.kind === 1 ? 10.5 : v.kind === 3 ? 4.5 : 8;
        p.set(a.x + Math.cos(a.a) * lead, 0.06, a.z + Math.sin(a.a) * lead);
        // The pool's long side runs along the street ahead of the vehicle.
        q.setFromAxisAngle(up, -a.a - Math.PI / 2).multiply(flat);
        m.compose(p, q, s);
        pools.setMatrixAt(i, m);
      }
    });
    for (const f of fleets) f.flush();
    if (pools) pools.instanceMatrix.needsUpdate = true;
    // People
    walkers.forEach((w, i) => {
      w.s += w.speed * w.dir * dt;
      if (w.s > w.path.len) w.s -= w.path.len;
      if (w.s < 0) w.s += w.path.len;
      const a = sample(w.path, w.s);
      const k = Math.min(1, w.s / 3, (w.path.len - w.s) / 3);
      q.setFromAxisAngle(up, -(a.a + (w.dir < 0 ? Math.PI : 0)));
      const stride = Math.sin(time * 4.4 * w.speed + w.phase);
      p.set(a.x, 0.025 - 0.055 * stride * stride, a.z);
      s.setScalar(Math.max(0.001, k));
      m.compose(p, q, s);
      people.set(i, m);
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1;
        hip.makeTranslation(0, 0.82, side * 0.12).multiply(swing.makeRotationZ(side * stride * 0.42));
        legs.set(2 * i + j, hip.premultiply(m));
      }
    });
    people.flush();
    legs.flush();
    for (const puff of steam) {
      puff.t += dt * 0.35;
      if (puff.t > 1) puff.t -= 1;
      const t = puff.t,
        lean = t * (0.3 + wind.speed * 0.8);
      puff.sprite.position.set(puff.x + wind.x * lean, 1.35 + t * 1.6, puff.z + wind.z * lean);
      puff.sprite.scale.setScalar(0.3 + t * 1.1);
      (puff.sprite.material as T.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.5;
    }
    // Mist drifts with the wind and wraps round the scene.
    for (const b of mist) {
      b.sprite.position.x += wind.x * b.speed * (0.4 + wind.speed * 0.5) * dt;
      b.sprite.position.z += wind.z * b.speed * (0.4 + wind.speed * 0.5) * dt;
      if (Math.hypot(b.sprite.position.x, b.sprite.position.z) > 290) {
        b.sprite.position.x = -b.sprite.position.x * 0.9;
        b.sprite.position.z = -b.sprite.position.z * 0.9;
      }
    }
    smog.rotation.y = time * 0.004;
    smog.position.y = Math.sin(time * 0.3) * 0.6;
    // Shelters
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.6);
    for (const b of beams) (b.material as T.MeshBasicMaterial).opacity = (night ? 0.2 : 0.16) + 0.1 * pulse;
    for (const r of rings) {
      const k = 1 + ((time * 0.35) % 1) * 0.5;
      r.scale.setScalar(k);
      (r.material as T.MeshBasicMaterial).opacity = 0.8 * (1.5 - k) * 2;
    }
    flames.forEach((f, i) => {
      const flicker = 0.82 + 0.18 * Math.sin(time * 17 + i * 3) * Math.sin(time * 7.3 + i);
      f.scale.set(flicker, 0.85 + 0.3 * flicker, flicker);
    });
    lights.forEach((l, i) => (l.intensity = (night ? 60 : 10) * (0.85 + 0.15 * Math.sin(time * 13 + i * 2))));
    for (const e of embers) {
      for (let i = 0; i < emberCount; i++) {
        e.life[i] += dt * 0.45;
        if (e.life[i] > 1) e.life[i] -= 1;
        const t = e.life[i],
          swirl = i * 2.4 + time * 0.8;
        e.pos[i * 3] = e.fire[0] + Math.cos(swirl) * 0.25 * (1 + t * 2);
        e.pos[i * 3 + 1] = 1 + t * 5.5;
        e.pos[i * 3 + 2] = e.fire[1] + Math.sin(swirl) * 0.25 * (1 + t * 2);
      }
      e.geo.attributes.position.needsUpdate = true;
    }
    for (const puff of smoke) {
      puff.t += dt * 0.12;
      if (puff.t > 1) puff.t -= 1;
      const t = puff.t;
      // Smoke leans downwind: more in a breeze, straight up when calm.
      const lean = t * (0.6 + wind.speed * 2.2);
      puff.sprite.position.set(puff.fire[0] + wind.x * lean, 1.6 + t * 9, puff.fire[1] + wind.z * lean);
      puff.sprite.scale.setScalar(1 + t * 5);
      (puff.sprite.material as T.SpriteMaterial).opacity = Math.sin(t * Math.PI) * (night ? 0.28 : 0.38);
    }
  }
  update(0, 0);

  return {
    group,
    update,
    dispose() {
      group.traverse((o) => {
        const mesh = o as T.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as T.Material | T.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
