import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { seedRandom } from "@/lib/cities/random";
import type { ShelterSection } from "@/lib/cold/dusib";
import type { Wind } from "./weather";
import { PALETTE, type Air, type MaterialLibrary, type Quality } from "./look";
import { loadModelParts, lodForQuality, type ModelName, type ModelParts } from "./models";

/**
 * Winter life for a district street scene: traffic and people moving along the
 * mapped streets, drifting mist and smog driven by air quality, ground contact
 * shadows under movers, and every located DUSIB shelter built where DUSIB's
 * map puts it, with a light beacon and a brazier out front.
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
  let lo = 0;
  let hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const k = (s - p.cum[lo]) / Math.max(1e-6, p.cum[hi] - p.cum[lo]);
  const ax = p.pts[lo * 2];
  const az = p.pts[lo * 2 + 1];
  const bx = p.pts[hi * 2];
  const bz = p.pts[hi * 2 + 1];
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
      let best = -1;
      let turn = 0.65;
      let flip = false;
      for (const j of ends.get(k) ?? []) {
        if (used.has(j)) continue;
        const l = lines[j];
        const forward = key(l[0], l[1]) === k;
        const next = forward
          ? Math.atan2(l[3] - l[1], l[2] - l[0])
          : Math.atan2(l[l.length - 3] - l[l.length - 1], l[l.length - 4] - l[l.length - 2]);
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
  const n = p.length / 2;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let nx = 0;
    let nz = 0;
    for (const [a, b] of [
      [i - 1, i],
      [i, i + 1],
    ]) {
      if (a < 0 || b >= n) continue;
      const dx = p[b * 2] - p[a * 2];
      const dz = p[b * 2 + 1] - p[a * 2 + 1];
      const l = Math.hypot(dx, dz) || 1;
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
    const ax = p[i - 2];
    const az = p[i - 1];
    const bx = p[i];
    const bz = p[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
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

// ─── Instanced templates (fallback box models when GLBs are not yet loaded) ──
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
const V = PALETTE.vehicles;
const CL = PALETTE.clothing;

function car(): Part[][] {
  const l = 4.2;
  const w = 1.82;
  const paint: Part[] = [
    [0, 0.65, 0, l, 0.77, w, WHITE],
    [-0.18, 1.55, 0, 2.3, 0.16, w, WHITE],
  ];
  const fixed: Part[] = [
    [-0.18, 1.18, 0, 2.45, 0.64, w - 0.1, V.glass],
    [-l / 2 - 0.05, 0.34, 0, 0.13, 0.1, w, V.bumper],
  ];
  const lights: Part[] = [];
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) fixed.push([k * l * 0.32, 0.34, s * w * 0.45, 0.72, 0.68, 0.27, V.tyre]);
    lights.push([l / 2, 0.72, s * w * 0.34, 0.09, 0.2, 0.4, V.headlight], [-l / 2, 0.7, s * w * 0.34, 0.09, 0.18, 0.4, V.taillight]);
  }
  return [paint, fixed, lights];
}
function bus(): Part[][] {
  const l = 9.6;
  const w = 2.45;
  const paint: Part[] = [
    [0, 0.65, 0, l, 0.77, w, WHITE],
    [-0.18, 2.64, 0, l, 0.16, w, WHITE],
  ];
  for (let j = -4; j <= 4; j += 1.25) paint.push([j, 1.85, 0, 0.1, 1.52, w, WHITE]);
  const fixed: Part[] = [[-0.18, 1.8, 0, l - 0.21, 1.5, w - 0.1, V.glass]];
  const lights: Part[] = [];
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) fixed.push([k * l * 0.32, 0.34, s * w * 0.45, 0.72, 0.68, 0.27, V.tyre]);
    lights.push([l / 2, 0.72, s * w * 0.34, 0.09, 0.2, 0.4, V.headlight], [-l / 2, 0.7, s * w * 0.34, 0.09, 0.18, 0.4, V.taillight]);
  }
  return [paint, fixed, lights];
}
function auto(): Part[][] {
  const fixed: Part[] = [
    [0, 0.61, 0, 2.55, 0.78, 1.45, V.autoGreen],
    [-0.15, 1.28, 0, 2.08, 0.69, 1.32, V.autoCanopyDark],
    [-0.15, 1.74, 0, 2.25, 0.25, 1.48, V.autoYellow],
    [-1.2, 1.37, 0, 0.14, 0.65, 1.39, V.autoRearYellow],
    [1.06, 0.29, 0, 0.57, 0.58, 0.23, V.tyre],
  ];
  for (const k of [-1, 1]) fixed.push([-0.8, 0.29, k * 0.68, 0.56, 0.58, 0.21, V.tyre]);
  return [[], fixed, [[1.3, 0.8, 0, 0.08, 0.2, 0.3, V.headlight]]];
}
function twoWheeler(): Part[][] {
  return [
    [
      [0.1, 0.55, 0, 1.3, 0.42, 0.42, WHITE],
      [0.72, 0.85, 0, 0.22, 0.62, 0.36, WHITE],
    ],
    [
      [0.75, 0.3, 0, 0.56, 0.56, 0.12, V.tyre],
      [-0.62, 0.3, 0, 0.56, 0.56, 0.12, V.tyre],
      [-0.2, 0.84, 0, 0.8, 0.14, 0.34, V.frameDark],
      [-0.05, 0.95, 0.17, 0.5, 0.2, 0.13, CL.trousers],
      [-0.05, 0.95, -0.17, 0.5, 0.2, 0.13, CL.trousers],
      [0.86, 1.18, 0, 0.06, 0.08, 0.6, V.bumper],
      [0.84, 0.95, 0, 0.06, 0.14, 0.16, V.headlight],
    ],
    [
      [-0.18, 1.42, 0, 0.34, 0.62, 0.46, WHITE],
      [-0.12, 1.92, 0, 0.32, 0.32, 0.3, WHITE],
    ],
  ];
}
function eRickshaw(): Part[][] {
  const fixed: Part[] = [
    [0, 0.55, 0, 2.6, 0.5, 1.2, V.eRickBody],
    [0, 1.85, 0, 2.7, 0.1, 1.3, V.eRickCanopy],
    [1.25, 1.2, 0, 0.1, 1.25, 0.1, V.frameDark],
    [-1.25, 1.2, 0.58, 0.08, 1.25, 0.08, V.frameDark],
    [-1.25, 1.2, -0.58, 0.08, 1.25, 0.08, V.frameDark],
    [1.15, 1.1, 0, 0.05, 0.5, 1.0, V.eRickGlass],
    [0.95, 0.3, 0, 0.5, 0.5, 0.14, V.tyre],
  ];
  for (const k of [-1, 1]) fixed.push([-0.8, 0.3, k * 0.58, 0.5, 0.5, 0.14, V.tyre]);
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
function cart(): Part[][] {
  return [
    [
      [0, 2.35, 0, 2.4, 0.12, 2.4, WHITE],
      [0, 2.5, 0, 1.4, 0.18, 1.4, WHITE],
    ],
    [
      [0, 0.85, 0, 1.9, 0.18, 1.0, CL.cartTop],
      [0, 0.55, 0, 1.8, 0.45, 0.9, CL.cartBase],
      [0.6, 0.32, 0.5, 0.56, 0.56, 0.08, V.tyre],
      [0.6, 0.32, -0.5, 0.56, 0.56, 0.08, V.tyre],
      [0, 1.6, 0, 0.06, 1.5, 0.06, V.bumper],
      [0.45, 1.1, 0, 0.42, 0.36, 0.42, CL.cartMetal],
      [-0.4, 1.02, 0.2, 0.3, 0.2, 0.3, CL.cartFoodA],
      [-0.4, 1.02, -0.22, 0.3, 0.2, 0.3, CL.cartFoodB],
      [0, 0.42, 1.0, 0.18, 0.84, 0.17, CL.trousers],
      [0, 1.62, 1.0, 0.26, 0.28, 0.26, CL.skin],
    ],
    [[0, 1.12, 1.0, 0.34, 0.62, 0.5, WHITE]],
  ];
}
function person(): Part[][] {
  return [
    [
      [0, 1.12, 0, 0.34, 0.62, 0.5, WHITE],
      [0, 1.06, 0.31, 0.14, 0.56, 0.13, WHITE],
      [0, 1.06, -0.31, 0.14, 0.56, 0.13, WHITE],
    ],
    [[0, 1.62, 0, 0.26, 0.28, 0.26, CL.skin]],
    [
      [0, 1.82, 0, 0.3, 0.16, 0.3, WHITE],
      [0, 1.44, 0, 0.38, 0.12, 0.52, WHITE],
    ],
  ];
}

class Fleet {
  meshes: T.InstancedMesh[] = [];
  private group: T.Group;
  private count: number;
  private matrices: T.Matrix4[] = [];
  private tintA: (T.Color | null)[] = [];
  private tintB: (T.Color | null)[] = [];
  private disposed = false;

  constructor(parts: Part[][], count: number, group: T.Group, glow: boolean, makeMat: () => T.Material, makeGlow: () => T.Material) {
    this.group = group;
    this.count = count;
    if (!count) return;
    for (let i = 0; i < count; i++) {
      this.matrices.push(new T.Matrix4());
      this.tintA.push(null);
      this.tintB.push(null);
    }
    const [paint, fixed, third] = parts.map(template);
    const add = (g: T.BufferGeometry | null, m: T.Material) => {
      if (!g) return;
      const mesh = new T.InstancedMesh(g, m, count);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = count;
      group.add(mesh);
      this.meshes.push(mesh);
    };
    add(paint, makeMat());
    add(fixed, makeMat());
    add(third, glow ? makeGlow() : makeMat());
  }

  set(i: number, m: T.Matrix4) {
    if (this.matrices[i]) this.matrices[i].copy(m);
    for (const mesh of this.meshes) mesh.setMatrixAt(i, m);
  }

  colour(i: number, mesh: number, c: T.Color) {
    if (mesh === 0) this.tintA[i] = c.clone();
    else if (mesh === 2) this.tintB[i] = c.clone();
    this.meshes[mesh]?.setColorAt(i, c);
  }

  /**
   * Swaps fallback box meshes for instanced Blender GLB part geometries
   * (`paint`, `fixed`, `glass`, `lights`, `cloth`), preserving all instance
   * matrices and per-instance colours from palette.ts.
   */
  upgradeFromGlb(
    parts: ModelParts,
    mats: {
      paint: () => T.Material;
      fixed: () => T.Material;
      glass: () => T.Material;
      lights: () => T.Material;
      cloth: () => T.Material;
    },
    fixedTint?: { paint?: string; cloth?: string },
  ) {
    if (this.disposed || !this.count) return;
    const old = this.meshes;
    const next: T.InstancedMesh[] = [];
    const build = (geo: T.BufferGeometry | undefined, mat: T.Material, tintSource: "a" | "b" | "fixed", staticColor?: string) => {
      if (!geo) return;
      const mesh = new T.InstancedMesh(geo.clone(), mat, this.count);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = this.count;
      const tmp = new T.Color();
      for (let i = 0; i < this.count; i++) {
        mesh.setMatrixAt(i, this.matrices[i]);
        if (tintSource === "a" && this.tintA[i]) mesh.setColorAt(i, this.tintA[i]!);
        else if (tintSource === "b" && this.tintB[i]) mesh.setColorAt(i, this.tintB[i]!);
        else if (staticColor) mesh.setColorAt(i, tmp.set(staticColor));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      next.push(mesh);
    };
    build(parts.paint, mats.paint(), fixedTint?.paint ? "fixed" : "a", fixedTint?.paint);
    build(parts.fixed, mats.fixed(), "fixed");
    build(parts.glass, mats.glass(), "fixed");
    build(parts.cloth, mats.cloth(), fixedTint?.cloth ? "fixed" : "b", fixedTint?.cloth);
    build(parts.lights, mats.lights(), "fixed");
    if (!next.length) return;
    for (const m of old) {
      this.group.remove(m);
      m.geometry.dispose();
      (m.material as T.Material).dispose();
      m.dispose();
    }
    this.meshes = next;
  }

  markDisposed() {
    this.disposed = true;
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
  g.addColorStop(0, "#000000");
  g.addColorStop(0.55, "#595959");
  g.addColorStop(1, "#ffffff");
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 256);
  return new T.CanvasTexture(canvas);
}
function signTexture() {
  const S = PALETTE.shelters;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = S.signBg;
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = S.signBorder;
  c.lineWidth = 8;
  c.strokeRect(6, 6, 500, 116);
  c.fillStyle = S.signText;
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
  x: number;
  z: number;
  angle: number;
  mapped: boolean;
  top: number;
  front: number;
};

function shelterStructure(
  spot: ShelterSpot,
  group: T.Group,
  night: boolean,
  sign: T.Texture,
  materials?: MaterialLibrary,
  quality: Quality = "high",
  onModelReady?: () => void,
) {
  const S = PALETTE.shelters;
  const std = (color: string, fabric = false) =>
    materials
      ? fabric
        ? materials.fabric({ color })
        : materials.roof({ vertexColors: false, color, side: T.FrontSide })
      : new T.MeshStandardMaterial({ color, roughness: 0.9 });
  const warm = materials
    ? materials.lamp({ color: S.warmWindow, emissive: S.warmEmissive, emissiveIntensity: night ? 1.15 : 0.35 })
    : new T.MeshStandardMaterial({ color: S.warmWindow, emissive: S.warmEmissive, emissiveIntensity: night ? 1.15 : 0.35 });
  const add = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, ry = spot.angle, parent: T.Group = group) => {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(spot.x + x, y, spot.z + z);
    mesh.rotation.y = -ry;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const u = Math.cos(spot.angle);
  const v = Math.sin(spot.angle);
  const local = (s: number, t: number): [number, number] => [s * u - t * v, s * v + t * u];
  if (!spot.mapped) {
    const fallbackGroup = new T.Group();
    group.add(fallbackGroup);
    if (spot.section === "porta-cabin") {
      for (const k of [-1, 0, 1]) {
        const [x, z] = local(k * 6.6, 0);
        add(new T.BoxGeometry(6, 2.6, 2.5), std(S.portaWall), x, 1.5, z, spot.angle, fallbackGroup);
        add(new T.BoxGeometry(6.04, 0.42, 2.54), std(S.portaStripe), x, 0.45, z, spot.angle, fallbackGroup);
        add(new T.BoxGeometry(6.1, 0.14, 2.6), std(S.portaRoof), x, 2.87, z, spot.angle, fallbackGroup);
        const [wx, wz] = local(k * 6.6, 1.27);
        add(new T.BoxGeometry(3.6, 0.7, 0.05), warm, wx, 1.75, wz, spot.angle, fallbackGroup);
      }
    } else if (spot.section === "building" || spot.section === "temporary") {
      add(new T.BoxGeometry(15, 6.6, 9), std(S.buildingWall), 0, 3.3, 0, spot.angle, fallbackGroup);
      add(new T.BoxGeometry(15.4, 0.4, 9.4), std(S.buildingTrim), 0, 6.8, 0, spot.angle, fallbackGroup);
      for (const y of [1.9, 5]) {
        const [wx, wz] = local(0, 4.53);
        add(new T.BoxGeometry(12.5, 1, 0.05), warm, wx, y, wz, spot.angle, fallbackGroup);
      }
    } else {
      add(new T.BoxGeometry(13, 2.4, 9), std(S.tentWall, true), 0, 1.2, 0, spot.angle, fallbackGroup);
      const roofMat = materials
        ? materials.fabric({ color: S.tentRoof, flatShading: true })
        : new T.MeshStandardMaterial({ color: S.tentRoof, flatShading: true });
      const roof = add(new T.ConeGeometry(8.6, 3.4, 4, 1), roofMat, 0, 4.1, 0, spot.angle, fallbackGroup);
      roof.geometry.rotateY(Math.PI / 4);
      roof.geometry.scale(1.18, 1, 0.86);
      const [wx, wz] = local(0, 4.53);
      add(new T.BoxGeometry(3, 1.9, 0.05), warm, wx, 0.95, wz, spot.angle, fallbackGroup);
    }

    if (typeof window !== "undefined") {
      const modelName: ModelName =
        spot.section === "porta-cabin"
          ? "shelter-porta-cabin"
          : spot.section === "building" || spot.section === "temporary"
            ? "shelter-building"
            : "shelter-tent";
      const paintCol =
        modelName === "shelter-porta-cabin" ? S.portaWall : modelName === "shelter-building" ? S.buildingWall : S.tentRoof;
      const fixedCol =
        modelName === "shelter-porta-cabin" ? S.portaStripe : modelName === "shelter-building" ? S.buildingTrim : S.signPost;
      void loadModelParts(modelName, lodForQuality(quality)).then((parts) => {
        if (!group.parent || !parts) return;
        const glbGroup = new T.Group();
        glbGroup.position.set(spot.x, 0, spot.z);
        glbGroup.rotation.y = -spot.angle;
        const mount = (geo: T.BufferGeometry | undefined, mat: T.Material) => {
          if (!geo) return;
          const m = new T.Mesh(geo.clone(), mat);
          m.castShadow = m.receiveShadow = true;
          glbGroup.add(m);
        };
        mount(parts.paint, std(paintCol, modelName === "shelter-tent"));
        mount(parts.fixed, std(fixedCol));
        mount(parts.cloth, std(S.tentWall, true));
        mount(parts.lights, warm.clone());
        if (glbGroup.children.length) {
          fallbackGroup.visible = false;
          group.add(glbGroup);
          onModelReady?.();
        }
      });
    }
  }
  const [sx, sz] = local(0, spot.front);
  const boardMat = materials
    ? materials.lamp({ map: sign, side: T.DoubleSide, hazed: true })
    : new T.MeshBasicMaterial({ map: sign, side: T.DoubleSide, toneMapped: false });
  const board = add(new T.PlaneGeometry(4.6, 1.15), boardMat, sx, 3.3, sz);
  board.castShadow = false;
  for (const k of [-1, 1]) {
    const [px, pz] = local(k * 2.1, spot.front);
    add(new T.BoxGeometry(0.12, 2.8, 0.12), std(S.signPost), px, 1.4, pz);
  }
}

// ─── The winter layer ─────────────────────────────────────────────────────
export type WinterInput = {
  lanes: { pts: number[]; bus: boolean }[];
  walks: number[][];
  stalls: [number, number, number][];
  shelters: ShelterSpot[];
  night: boolean;
  mobile: boolean;
  materials?: MaterialLibrary;
  quality?: Quality;
  onModelReady?: () => void;
  maxMovers?: number;
  maxWalkers?: number;
  maxMist?: number;
  maxSpecks?: number;
};

export function winterLife({
  lanes,
  walks,
  stalls,
  shelters,
  night,
  mobile,
  materials,
  quality = "high",
  onModelReady,
  maxMovers,
  maxWalkers,
  maxMist,
  maxSpecks,
}: WinterInput) {
  const group = new T.Group();
  const disposables: { dispose(): void }[] = [];
  const rand = seedRandom(9137);
  const m = new T.Matrix4();
  const shadowM = new T.Matrix4();
  const q = new T.Quaternion();
  const p = new T.Vector3();
  const s = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
  const c = new T.Color();

  const vehicleMat = () => (materials ? materials.vehicle() : new T.MeshStandardMaterial({ vertexColors: true }));
  const personMat = () => (materials ? materials.person() : new T.MeshStandardMaterial({ vertexColors: true }));
  const lightMat = () => (materials ? materials.lamp({ vertexColors: true, hazed: true }) : new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

  // Traffic
  type Mover = { path: Path; s: number; base: number; speed: number; phase: number; kind: number; slot: number };
  const movers: Mover[] = [];
  const reach = (p2: Path) => {
    let best = Infinity;
    for (let i = 0; i < p2.pts.length; i += 2) best = Math.min(best, Math.hypot(p2.pts[i], p2.pts[i + 1]));
    return best;
  };
  const paths = (lanes.map((l) => ({ path: makePath(l.pts), bus: l.bus })).filter((l) => l.path && l.path.len > 24) as { path: Path; bus: boolean }[])
    .map((l) => ({ ...l, near: reach(l.path) }))
    .sort((a, b) => a.near - b.near);
  const cap = maxMovers ?? (mobile ? 200 : 460);
  const counts = [0, 0, 0, 0, 0];
  for (const { path, bus: wide } of paths) {
    const speed = 5 + rand() * 4;
    const phase = rand() * 6.28;
    for (let d = rand() * 12; d < path.len - 4; ) {
      if (movers.length >= cap) break;
      const r = rand();
      const kind = wide && r < 0.08 ? 1 : r < 0.38 ? 3 : r < 0.53 ? 2 : r < 0.6 ? 4 : 0;
      movers.push({ path, s: d, base: speed, speed, phase, kind, slot: counts[kind]++ });
      d += (kind === 1 ? 16 : kind === 3 ? 6 : 10) + rand() * 14;
    }
  }
  const fleets = [car(), bus(), auto(), twoWheeler(), eRickshaw()].map(
    (parts, k) => new Fleet(parts, counts[k], group, k <= 2, vehicleMat, lightMat),
  );
  for (const v of movers) {
    if (v.kind === 0) fleets[0].colour(v.slot, 0, c.set(V.carPaints[Math.floor(rand() * V.carPaints.length)]));
    if (v.kind === 1) fleets[1].colour(v.slot, 0, c.set(V.busPaints[rand() < 0.5 ? 0 : 1]));
    if (v.kind === 3) {
      fleets[3].colour(v.slot, 0, c.set(V.bikePaints[Math.floor(rand() * V.bikePaints.length)]));
      fleets[3].colour(v.slot, 2, c.set(CL.jackets[Math.floor(rand() * CL.jackets.length)]));
    }
    if (v.kind === 4) {
      fleets[4].colour(v.slot, 0, c.set(V.eRickTrim[rand() < 0.5 ? 0 : 1]));
      fleets[4].colour(v.slot, 2, c.set(CL.jackets[Math.floor(rand() * CL.jackets.length)]));
    }
  }

  // Headlight pools after dark
  const poolTex = softTexture([
    [0, "rgba(255,226,160,0.85)"],
    [0.45, "rgba(255,206,130,0.28)"],
    [1, "rgba(255,200,120,0)"],
  ]);
  disposables.push(poolTex);
  const pools =
    night && movers.length
      ? new T.InstancedMesh(
          new T.PlaneGeometry(7, 11),
          materials
            ? materials.lamp({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, hazed: true })
            : new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }),
          movers.length,
        )
      : null;
  if (pools) {
    pools.frustumCulled = false;
    pools.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(pools);
  }

  // People on the pavements (4 distinct winter silhouettes)
  type Walker = { path: Path; s: number; speed: number; dir: number; phase: number; variant: number; slot: number };
  const walkers: Walker[] = [];
  const wcap = maxWalkers ?? (mobile ? 110 : 280);
  const wCounts = [0, 0, 0, 0];
  const pavements = walks
    .map(makePath)
    .filter((p2): p2 is Path => !!p2 && p2.len >= 12)
    .map((path) => ({ path, near: reach(path) }))
    .sort((a, b) => a.near - b.near);
  for (const { path } of pavements) {
    for (let d = rand() * 10; d < path.len && walkers.length < wcap; d += 6 + rand() * 16) {
      const variant = Math.floor(rand() * 4);
      walkers.push({ path, s: d, speed: 1.05 + rand() * 0.55, dir: rand() < 0.5 ? 1 : -1, phase: rand() * 6.28, variant, slot: wCounts[variant]++ });
    }
  }
  const peopleFleets = wCounts.map((cnt) => new Fleet(person(), cnt, group, false, personMat, lightMat));
  const legs = new Fleet(
    [
      [],
      [
        [0, -0.39, 0, 0.17, 0.78, 0.16, CL.trousers],
        [0.055, -0.76, 0, 0.28, 0.12, 0.17, CL.shoes],
      ],
      [],
    ],
    walkers.length * 2,
    group,
    false,
    personMat,
    lightMat,
  );
  const hip = new T.Matrix4();
  const swing = new T.Matrix4();
  walkers.forEach((w) => {
    peopleFleets[w.variant].colour(w.slot, 0, c.set(CL.jackets[Math.floor(rand() * CL.jackets.length)]));
    peopleFleets[w.variant].colour(w.slot, 2, c.set(CL.caps[Math.floor(rand() * CL.caps.length)]));
  });

  // Cheap ground contact shadows under moving vehicles and people (shadow map updates on demand only).
  const shadowCount = movers.length + walkers.length;
  const contactTex = softTexture([
    [0, PALETTE.shelters.contactShadow],
    [0.55, "rgba(12,18,26,0.16)"],
    [1, "rgba(12,18,26,0)"],
  ]);
  disposables.push(contactTex);
  const contactShadows = shadowCount
    ? new T.InstancedMesh(
        new T.PlaneGeometry(1, 1),
        new T.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: night ? 0.55 : 0.85 }),
        shadowCount,
      )
    : null;
  if (contactShadows) {
    contactShadows.frustumCulled = false;
    contactShadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.add(contactShadows);
  }
  const moverFootprint: [number, number][] = [
    [4.6, 2.2], // car
    [10.2, 2.9], // bus
    [2.9, 1.75], // auto
    [2.0, 0.9], // two-wheeler
    [3.0, 1.55], // e-rickshaw
  ];

  // Carts
  const carts = new Fleet(cart(), stalls.length, group, false, personMat, lightMat);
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
    carts.colour(i, 0, c.set(CL.umbrellas[Math.floor(rand() * CL.umbrellas.length)]));
    carts.colour(i, 2, c.set(CL.jackets[Math.floor(rand() * CL.jackets.length)]));
    const px = x + 0.45 * Math.cos(a);
    const pz = z + 0.45 * Math.sin(a);
    for (let k = 0; k < 3; k++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: steamTex, color: PALETTE.weather.flake, transparent: true, depthWrite: false, opacity: 0 }));
      group.add(sprite);
      steam.push({ sprite, x: px, z: pz, t: k / 3 });
    }
  });
  carts.flush();

  // Mist: low banks over the streets, scaling with air.fog and air.smog
  const mistTex = softTexture([
    [0, "rgba(255,255,255,0.9)"],
    [0.5, "rgba(255,255,255,0.35)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  disposables.push(mistTex);
  const mist: { sprite: T.Sprite; speed: number }[] = [];
  const mistMat = new T.SpriteMaterial({
    map: mistTex,
    color: night ? PALETTE.weather.mistNight : PALETTE.weather.mistDay,
    transparent: true,
    opacity: night ? 0.1 : 0.16,
    depthWrite: false,
  });
  const mistCount = maxMist ?? (mobile ? 26 : 48);
  for (let i = 0; i < mistCount; i++) {
    const sprite = new T.Sprite(mistMat);
    const r = 40 + rand() * 230;
    const a = rand() * Math.PI * 2;
    sprite.position.set(Math.cos(a) * r, 2.5 + rand() * 12, Math.sin(a) * r);
    const size = 38 + rand() * 50;
    sprite.scale.set(size, size * 0.42, 1);
    sprite.renderOrder = 3;
    group.add(sprite);
    mist.push({ sprite, speed: 0.5 + rand() * 0.9 });
  }

  // Smog specks hanging in the cold air, opacity driven by PM2.5 smog
  const specks = maxSpecks ?? (mobile ? 700 : 1600);
  const speckPos = new Float32Array(specks * 3);
  for (let i = 0; i < specks; i++) {
    speckPos[i * 3] = (rand() - 0.5) * 340;
    speckPos[i * 3 + 1] = 0.5 + rand() * 32;
    speckPos[i * 3 + 2] = (rand() - 0.5) * 340;
  }
  const speckGeo = new T.BufferGeometry();
  speckGeo.setAttribute("position", new T.BufferAttribute(speckPos, 3));
  const smogMat = new T.PointsMaterial({
    color: night ? PALETTE.weather.smogSpeckNight : PALETTE.weather.smogSpeckDay,
    size: 1.5,
    sizeAttenuation: false,
    transparent: true,
    opacity: night ? 0.2 : 0.25,
    depthWrite: false,
  });
  const smog = new T.Points(speckGeo, smogMat);
  smog.frustumCulled = false;
  group.add(smog);

  // Shelters
  const S = PALETTE.shelters;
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
    shelterStructure(spot, group, night, sign, materials, quality, onModelReady);
    const fire: [number, number] = [
      spot.x + 3.8 * Math.cos(spot.angle) - (spot.front + 0.6) * Math.sin(spot.angle),
      spot.z + 3.8 * Math.sin(spot.angle) + (spot.front + 0.6) * Math.cos(spot.angle),
    ];
    const beam = new T.Mesh(
      new T.CylinderGeometry(1.6, 2.8, 80, 24, 1, true),
      new T.MeshBasicMaterial({
        color: S.beacon,
        alphaMap: beamTex,
        transparent: true,
        opacity: 0.5,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    );
    beam.position.set(spot.x, spot.top + 40, spot.z);
    beam.renderOrder = 4;
    group.add(beam);
    beams.push(beam);
    const ring = new T.Mesh(
      new T.RingGeometry(8.5, 9.6, 48),
      new T.MeshBasicMaterial({
        color: S.ring,
        transparent: true,
        opacity: 0.7,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, 0.08, spot.z);
    group.add(ring);
    rings.push(ring);

    const [fx, fz] = fire;
    const drumMat = materials ? materials.roof({ vertexColors: false, color: S.drum, side: T.FrontSide }) : new T.MeshStandardMaterial({ color: S.drum });
    const drum = new T.Mesh(new T.CylinderGeometry(0.46, 0.4, 0.72, 12), drumMat);
    drum.position.set(fx, 0.36, fz);
    drum.castShadow = true;
    group.add(drum);
    const flame = new T.Mesh(
      new T.ConeGeometry(0.42, 1.1, 8),
      new T.MeshBasicMaterial({ color: S.flame, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }),
    );
    flame.position.set(fx, 1.2, fz);
    group.add(flame);
    flames.push(flame);
    const glow = new T.Mesh(
      new T.PlaneGeometry(9, 9),
      new T.MeshBasicMaterial({ map: poolTex, color: S.flame, transparent: true, opacity: night ? 0.9 : 0.35, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(fx, 0.05, fz);
    group.add(glow);
    if (nearest.includes(spot)) {
      const light = new T.PointLight(S.flame, night ? 60 : 10, 22, 1.8);
      light.position.set(fx, 2, fz);
      group.add(light);
      lights.push(light);
    }
    const pos = new Float32Array(emberCount * 3);
    const life = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) life[i] = rand();
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const points = new T.Points(
      geo,
      new T.PointsMaterial({ color: S.ember, size: 0.18, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }),
    );
    points.frustumCulled = false;
    group.add(points);
    embers.push({ pos, life, fire, geo });
    for (let k = 0; k < 5; k++) {
      const sprite = new T.Sprite(
        new T.SpriteMaterial({ map: smokeTex, color: night ? S.smokeNight : S.smokeDay, transparent: true, depthWrite: false, opacity: 0 }),
      );
      group.add(sprite);
      smoke.push({ sprite, fire, t: k / 5 });
    }
  }

  function setAir(air: Air) {
    const smogLevel = air.smog ?? 0.18;
    const fogLevel = air.fog ?? 0;
    // LOOK: smog speck opacity and mist opacity response to PM2.5 and fog
    smogMat.opacity = (night ? 0.05 : 0.04) + smogLevel * (night ? 0.42 : 0.56);
    smog.visible = smogMat.opacity > 0.04;
    mistMat.opacity = (night ? 0.04 : 0.05) + smogLevel * 0.12 + fogLevel * (night ? 0.24 : 0.36);
    mistMat.color.set(
      fogLevel > 0.35
        ? night
          ? PALETTE.atmosphere.fogNight
          : PALETTE.atmosphere.fogDay
        : night
          ? PALETTE.weather.mistNight
          : PALETTE.weather.mistDay,
    );
  }

  function update(dt: number, time: number, wind: Wind = { x: 0.7, z: 0.3, speed: 1 }, air?: Air) {
    if (air) setAir(air);

    movers.forEach((v, i) => {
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
      if (contactShadows) {
        const [fl, fw] = moverFootprint[v.kind];
        p.set(a.x, 0.03, a.z);
        q.setFromAxisAngle(up, -a.a).multiply(flat);
        s.set(Math.max(0.001, fl * k), Math.max(0.001, fw * k), 1);
        shadowM.compose(p, q, s);
        contactShadows.setMatrixAt(i, shadowM);
      }
      if (pools) {
        const lead = v.kind === 1 ? 10.5 : v.kind === 3 ? 4.5 : 8;
        p.set(a.x + Math.cos(a.a) * lead, 0.06, a.z + Math.sin(a.a) * lead);
        q.setFromAxisAngle(up, -a.a - Math.PI / 2).multiply(flat);
        s.setScalar(Math.max(0.001, k));
        m.compose(p, q, s);
        pools.setMatrixAt(i, m);
      }
    });
    for (const f of fleets) f.flush();
    if (pools) pools.instanceMatrix.needsUpdate = true;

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
      peopleFleets[w.variant].set(w.slot, m);
      if (contactShadows) {
        p.set(a.x, 0.03, a.z);
        s.set(Math.max(0.001, 0.85 * k), Math.max(0.001, 0.85 * k), 1);
        shadowM.compose(p, flat, s);
        contactShadows.setMatrixAt(movers.length + i, shadowM);
      }
      for (let j = 0; j < 2; j++) {
        const side = j ? 1 : -1;
        hip.makeTranslation(0, 0.82, side * 0.12).multiply(swing.makeRotationZ(side * stride * 0.42));
        legs.set(2 * i + j, hip.premultiply(m));
      }
    });
    for (const pf of peopleFleets) pf.flush();
    legs.flush();
    if (contactShadows) contactShadows.instanceMatrix.needsUpdate = true;

    for (const puff of steam) {
      puff.t += dt * 0.35;
      if (puff.t > 1) puff.t -= 1;
      const t = puff.t;
      const lean = t * (0.3 + wind.speed * 0.8);
      puff.sprite.position.set(puff.x + wind.x * lean, 1.35 + t * 1.6, puff.z + wind.z * lean);
      puff.sprite.scale.setScalar(0.3 + t * 1.1);
      (puff.sprite.material as T.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.5;
    }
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
        const t = e.life[i];
        const swirl = i * 2.4 + time * 0.8;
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
      const lean = t * (0.6 + wind.speed * 2.2);
      puff.sprite.position.set(puff.fire[0] + wind.x * lean, 1.6 + t * 9, puff.fire[1] + wind.z * lean);
      puff.sprite.scale.setScalar(1 + t * 5);
      (puff.sprite.material as T.SpriteMaterial).opacity = Math.sin(t * Math.PI) * (night ? 0.28 : 0.38);
    }
  }
  update(0, 0);

  // Asynchronously upgrade box fallback fleets to Blender GLB models (`near` or `far` LOD).
  let disposed = false;
  if (typeof window !== "undefined") {
    const lod = lodForQuality(quality);
    const glbMats = {
      vehiclePaint: () => (materials ? materials.vehicle({ vertexColors: false }) : new T.MeshStandardMaterial()),
      vehicleFixed: () => (materials ? materials.vehicle({ vertexColors: false, color: V.tyre, roughness: 0.78, metalness: 0.1 }) : new T.MeshStandardMaterial({ color: V.tyre })),
      vehicleGlass: () => (materials ? materials.vehicle({ vertexColors: false, color: V.glass, roughness: 0.2, metalness: 0.25 }) : new T.MeshStandardMaterial({ color: V.glass })),
      vehicleLights: () => (materials ? materials.lamp({ color: V.headlight, hazed: true }) : new T.MeshBasicMaterial({ color: V.headlight, toneMapped: false })),
      vehicleCloth: () => (materials ? materials.fabric({ vertexColors: false }) : new T.MeshStandardMaterial()),
      personPaint: () => (materials ? materials.person({ vertexColors: false }) : new T.MeshStandardMaterial()),
      personFixed: () => (materials ? materials.person({ vertexColors: false, color: CL.skin }) : new T.MeshStandardMaterial({ color: CL.skin })),
      personCloth: () => (materials ? materials.fabric({ vertexColors: false }) : new T.MeshStandardMaterial()),
    };
    const vehicleNames: readonly ModelName[] = ["car", "bus", "auto-rickshaw", "two-wheeler", "e-rickshaw"];
    vehicleNames.forEach((name, idx) => {
      if (!counts[idx]) return;
      void loadModelParts(name, lod).then((parts) => {
        if (disposed || !parts) return;
        const fixedTint =
          name === "auto-rickshaw"
            ? { paint: V.autoGreen, cloth: V.autoYellow }
            : name === "e-rickshaw"
              ? { cloth: V.eRickCanopy }
              : undefined;
        fleets[idx].upgradeFromGlb(
          parts,
          {
            paint: glbMats.vehiclePaint,
            fixed: glbMats.vehicleFixed,
            glass: glbMats.vehicleGlass,
            lights: glbMats.vehicleLights,
            cloth: glbMats.vehicleCloth,
          },
          fixedTint,
        );
        onModelReady?.();
      });
    });
    if (stalls.length) {
      void loadModelParts("cart", lod).then((parts) => {
        if (disposed || !parts) return;
        carts.upgradeFromGlb(parts, {
          paint: glbMats.personCloth,
          fixed: () => (materials ? materials.roof({ vertexColors: false, color: CL.cartTop, side: T.FrontSide }) : new T.MeshStandardMaterial({ color: CL.cartTop })),
          glass: glbMats.vehicleGlass,
          lights: glbMats.vehicleLights,
          cloth: glbMats.personPaint,
        });
        onModelReady?.();
      });
    }
    const personModels: readonly ModelName[] = ["person-1", "person-2", "person-3", "person-4"];
    personModels.forEach((name, idx) => {
      if (!wCounts[idx]) return;
      void loadModelParts(name, lod).then((parts) => {
        if (disposed || !parts) return;
        peopleFleets[idx].upgradeFromGlb(parts, {
          paint: glbMats.personPaint,
          fixed: glbMats.personFixed,
          glass: glbMats.vehicleGlass,
          lights: glbMats.vehicleLights,
          cloth: glbMats.personCloth,
        });
        onModelReady?.();
      });
    });
  }

  return {
    group,
    update,
    setAir,
    dispose() {
      disposed = true;
      for (const f of fleets) f.markDisposed();
      for (const pf of peopleFleets) pf.markDisposed();
      legs.markDisposed();
      carts.markDisposed();
      group.traverse((o) => {
        const mesh = o as T.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as T.Material | T.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      for (const d of disposables) d.dispose();
    },
  };
}
