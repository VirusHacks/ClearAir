import * as T from "three";
import { seedRandom } from "../../../lib/cities/random";
import { PALETTE, type MaterialLibrary, type Quality } from "./look";
import { loadModelParts, lodForQuality, type ModelName, type ModelParts } from "./models";

export type FacadeType = "oldResidential" | "plotted" | "shopfront" | "office";

export type BuildingStyleInput = {
  districtId: string;
  roadRank: number;
  footprintArea: number;
  height: number;
  seed: number;
};

const OLD_DISTRICTS = new Set(["old-delhi", "central-north-delhi", "north-east-delhi", "east-delhi"]);
const COMMERCIAL_DISTRICTS = new Set(["new-delhi", "central-delhi", "south-delhi"]);

/**
 * Deterministically picks one of four Delhi building facade archetypes from
 * district, nearest road class, footprint area, and height (never camera-local),
 * so panning never restyles or moves a building.
 */
export function chooseFacadeType({ districtId, roadRank, footprintArea, height, seed }: BuildingStyleInput): FacadeType {
  if (height >= 17 || (COMMERCIAL_DISTRICTS.has(districtId) && footprintArea >= 360 && roadRank <= 2)) {
    return "office";
  }
  if (roadRank <= 2 && height >= 6 && height < 17) {
    return seed % 5 === 0 ? "plotted" : "shopfront";
  }
  if (OLD_DISTRICTS.has(districtId) || footprintArea < 130) {
    return seed % 4 === 0 ? "shopfront" : "oldResidential";
  }
  return seed % 3 === 0 ? "oldResidential" : "plotted";
}

// A single indexed mesh per facade archetype and one for roofs.
class Faces {
  points: number[] = [];
  colours: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  vertex(x: number, y: number, z: number, c: T.Color, u = 0, v = 0) {
    this.points.push(x, y, z);
    this.colours.push(c.r, c.g, c.b);
    this.uv.push(u, v);
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colours, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const m = new T.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

// LOOK: procedural facade window textures for each of the four Delhi archetypes
function facadeTexture(type: FacadeType, night: boolean, emission: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const seedOffset = type === "oldResidential" ? 11 : type === "plotted" ? 29 : type === "shopfront" ? 47 : 73;
  const rand = seedRandom(4242 + seedOffset);
  const W = PALETTE.windows;

  c.fillStyle = emission ? "#000000" : "#ffffff";
  c.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const x = i * 64;
      const y = j * 64;
      const isGroundRow = j === 7;
      const litChance = type === "office" ? 0.55 : type === "shopfront" && isGroundRow ? 0.72 : 0.38;
      const lit = night && rand() < litChance;

      if (type === "office") {
        // Horizontal curtain-wall glass strips with mullions
        if (emission) {
          if (lit) {
            c.fillStyle = W.litEmissive;
            c.fillRect(x + 3, y + 14, 58, 36);
          }
        } else {
          c.fillStyle = W.band;
          c.fillRect(x, y, 64, 12);
          c.fillStyle = lit ? W.litDay : W.officeGlass;
          c.fillRect(x + 2, y + 12, 60, 42);
          c.fillStyle = W.officeMullion;
          c.fillRect(x, y + 12, 3, 42);
          c.fillRect(x + 31, y + 12, 2, 42);
          c.fillStyle = W.sillShadow;
          c.fillRect(x, y + 54, 64, 10);
        }
      } else if (type === "shopfront" && isGroundRow) {
        // Ground-floor shutters + coloured sign fascia below residential floors
        if (emission) {
          if (lit) {
            c.fillStyle = W.litEmissive;
            c.fillRect(x + 6, y + 18, 52, 42);
          }
        } else {
          c.fillStyle = W.shopSign[(i + seedOffset) % W.shopSign.length];
          c.fillRect(x + 2, y + 2, 60, 14);
          c.fillStyle = lit ? W.litDay : W.shopShutter;
          c.fillRect(x + 5, y + 18, 54, 44);
          c.fillStyle = W.shadeTop;
          for (let slat = 24; slat < 60; slat += 7) c.fillRect(x + 6, y + slat, 52, 2);
        }
      } else if (type === "oldResidential") {
        // Compact older residential bays with deeper lintel/chajja shadow
        if (emission) {
          if (lit) {
            c.fillStyle = W.litEmissive;
            c.fillRect(x + 14, y + 18, 36, 28);
          }
        } else {
          c.fillStyle = W.sillShadow;
          c.fillRect(x, y, 64, 5);
          c.fillStyle = W.frame;
          c.fillRect(x + 11, y + 13, 42, 38);
          c.fillStyle = lit ? W.litDay : rand() > 0.35 ? W.glassDark : W.glassMid;
          c.fillRect(x + 14, y + 17, 36, 29);
          c.fillStyle = W.shadeTop;
          c.fillRect(x + 9, y + 11, 46, 5);
          c.fillStyle = W.sill;
          c.fillRect(x + 10, y + 46, 44, 4);
        }
      } else {
        // Plotted housing: wider balcony/window bay with crisp sill
        if (emission) {
          if (lit) {
            c.fillStyle = W.litEmissive;
            c.fillRect(x + 10, y + 15, 44, 32);
          }
        } else {
          c.fillStyle = W.band;
          c.fillRect(x, y, 64, 4);
          c.fillStyle = W.frame;
          c.fillRect(x + 6, y + 11, 52, 42);
          c.fillStyle = lit ? W.litDay : rand() > 0.4 ? W.glassDark : W.glassMid;
          c.fillRect(x + 9, y + 14, 46, 33);
          c.fillStyle = W.shadeTop;
          c.fillRect(x + 9, y + 14, 46, 5);
          c.fillStyle = W.mullion;
          c.fillRect(x + 31, y + 15, 2, 32);
          c.fillStyle = W.sill;
          c.fillRect(x + 6, y + 47, 52, 4);
          c.fillStyle = W.sillShadow;
          c.fillRect(x + 5, y + 51, 54, 3);
        }
      }
    }
  }

  const t = new T.CanvasTexture(canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Single roof-equipment hook for parapets, stair blocks (mumty), and overhead
 * water tanks so the finish pass can swap or detail roof shapes in one place.
 * LOOK: roof items (parapet cap, stair head, overhead tank)
 */
export function addRoofItems(
  blocks: Blocks,
  poly: T.Vector2[],
  tris: number[][],
  height: number,
  rand: () => number,
  facadeType: FacadeType,
  cx: number,
  cz: number,
) {
  if (Math.hypot(cx, cz) >= 215 || rand() >= 0.68 || T.ShapeUtils.area(poly) ** 2 <= 6000) return;
  const area = ([i, j, k]: number[]) => Math.abs(T.ShapeUtils.area([poly[i], poly[j], poly[k]]));
  const tri = tris.reduce((a, b) => (area(a) > area(b) ? a : b));
  const [a, b, c] = tri.map((i) => poly[i]);
  const rx = (a.x + b.x + c.x) / 3;
  const rz = (a.y + b.y + c.y) / 3;
  if (area(tri) <= 25) return;

  const eq = PALETTE.roofEquipment;
  if (facadeType === "office") {
    // Mechanical penthouse block
    blocks.box(rx, height + 0.9, rz, 3.6, 1.8, 2.8, 0, eq.stairBlock);
    blocks.box(rx, height + 1.9, rz, 3.8, 0.2, 3.0, 0, eq.stairCap);
  } else {
    // Delhi residential stair block (mumty) + overhead plastic/concrete water tank
    blocks.box(rx, height + 0.65, rz, 2.4, 1.3, 1.9, 0, eq.stairBlock);
    blocks.box(rx, height + 1.4, rz, 2.58, 0.2, 2.05, 0, eq.stairCap);
    if (rand() < 0.65) {
      const tankColor = rand() < 0.55 ? eq.tankBlack : eq.waterTank;
      blocks.box(rx, height + 2.0, rz, 1.08, 1.05, 1.08, 0, tankColor);
    }
  }
}

type Entry = [number, number, number, number, number, number, number, string];
type TreeInstance = { x: number; z: number; r: number; yaw: number; color: string; variant: 0 | 1 | 2 | 3 };

const TREE_MODELS: readonly ModelName[] = ["tree-1", "tree-2", "tree-3", "tree-4"];

export class Blocks {
  private facadeWalls: Record<FacadeType, Faces> = {
    oldResidential: new Faces(),
    plotted: new Faces(),
    shopfront: new Faces(),
    office: new Faces(),
  };
  private roofs = new Faces();
  private boxes: Entry[] = [];
  private trunks: Entry[] = [];
  private branches: T.Matrix4[] = [];
  private leaves: Entry[] = [];
  private lights: Entry[] = [];
  private treeInstances: TreeInstance[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, a: number, c: string, glow = false) {
    (glow ? this.lights : this.boxes).push([x, y, z, w, h, d, a, c]);
  }

  tree(x: number, z: number, r: number, rand: () => number) {
    const k = rand();
    const crowns = PALETTE.foliage.crowns;
    const color = k < 0.28 ? crowns[0] : k < 0.55 ? crowns[1] : k < 0.82 ? crowns[2] : crowns[3];
    const yaw = rand() * 5;
    const tilt = rand() * 5;
    const variant: 0 | 1 | 2 | 3 = k < 0.18 ? 3 : k < 0.48 ? 0 : k < 0.78 ? 1 : 2;
    this.treeInstances.push({ x, z, r, yaw, color, variant });

    // Synchronous fallback geometry (replaced smoothly when Blender tree GLBs resolve)
    this.trunks.push([x, r * 0.84, z, 0.32, r * 1.7, 0.32, 0, PALETTE.foliage.trunk]);
    if (k < 0.18) {
      const up = new T.Vector3(0, 1, 0);
      const limb = (from: T.Vector3, to: T.Vector3, radius: number) => {
        const delta = to.clone().sub(from);
        const scale = new T.Vector3(radius, delta.length(), radius);
        const rot = new T.Quaternion().setFromUnitVectors(up, delta.normalize());
        this.branches.push(new T.Matrix4().compose(from.clone().lerp(to, 0.5), rot, scale));
      };
      for (let i = 0; i < 5; i++) {
        const a = yaw + i * 2.4;
        const base = new T.Vector3(x, r * (1 + i * 0.17), z);
        const fork = base.clone().addScaledVector(new T.Vector3(Math.cos(a), 1.2, Math.sin(a)), r * 0.48);
        limb(base, fork, 0.13);
        for (const angle of [a - 0.7, a + 0.7]) {
          limb(
            fork,
            fork.clone().addScaledVector(new T.Vector3(Math.cos(angle), 1.5 + 0.45 * Math.sin(tilt + angle), Math.sin(angle)), r * 0.39),
            0.07,
          );
        }
      }
      return;
    }
    this.leaves.push(
      [x, r * 1.85, z, r, r * 1.22, r, yaw, color],
      [x + r * 0.48, r * 1.58, z + r * 0.33, r * 0.74, r * 0.81, r * 0.76, tilt, color],
    );
  }

  building(
    path: number[],
    height: number,
    rand: () => number,
    tower = false,
    paint?: [wall: string, roof: string],
    facadeType: FacadeType = "plotted",
  ) {
    const n = path.length / 2;
    if (n < 3) return;
    const poly: T.Vector2[] = [];
    let x = 0;
    let z = 0;
    for (let j = 0; j < path.length; j += 2) {
      poly.push(new T.Vector2(path[j], path[j + 1]));
      x += path[j] / n;
      z += path[j + 1] / n;
    }
    const tris = T.ShapeUtils.triangulateShape(poly, []);
    if (!tris.length) return;
    const wallList = PALETTE.walls[facadeType];
    const color = new T.Color(paint?.[0] ?? wallList[Math.floor(rand() * wallList.length)]);
    const top = new T.Color(paint?.[1] ?? PALETTE.roofs[Math.floor(rand() * PALETTE.roofs.length)]);
    const trim = color.clone().multiplyScalar(0.76);
    const floors = Math.max(1, Math.round(height / 3.25));
    const phase = Math.floor(rand() * 8) / 8;
    const targetWalls = this.facadeWalls[facadeType];

    const tier = (scale: number, base: number, h: number) => {
      const ring = poly.map((p) => new T.Vector2(x + (p.x - x) * scale, z + (p.y - z) * scale));
      const offset = this.roofs.points.length / 3;
      for (const p of ring) this.roofs.vertex(p.x, h, p.y, top);
      for (const [a, b, c] of tris) this.roofs.indices.push(offset + c, offset + b, offset + a);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const len = a.distanceTo(b);
        const wall = (mesh: Faces, lo: number, hi: number, c: T.Color, u: number, v: number) => {
          const k = mesh.points.length / 3;
          mesh.vertex(a.x, lo, a.y, c, phase, 0);
          mesh.vertex(b.x, lo, b.y, c, phase + u, 0);
          mesh.vertex(b.x, hi, b.y, c, phase + u, v);
          mesh.vertex(a.x, hi, a.y, c, phase, v);
          mesh.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
        };
        wall(targetWalls, base, h, color, Math.max(1, Math.round(len / 3.1)) / 8, Math.max(1, Math.round((h - base) / 3.25)) / 8);
        wall(this.roofs, h, h + 0.48, trim, 0, 0);
        if (len > 5 && Math.abs(x) < 145 && Math.abs(z) < 145) {
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          this.box((a.x + b.x) / 2, h + 0.48, (a.y + b.y) / 2, len + 0.12, 0.19, 0.32, angle, PALETTE.roofParapetTrim);
          if (!base && len > 8 && (facadeType === "shopfront" ? rand() < 0.72 : rand() < 0.35)) {
            this.box(
              (a.x + b.x) / 2,
              3,
              (a.y + b.y) / 2,
              len * 0.85,
              0.32,
              2.1,
              angle,
              PALETTE.awnings[Math.floor(rand() * PALETTE.awnings.length)],
            );
          }
        }
      }
    };
    if (tower && floors > 6) {
      tier(1, 0, 9.75);
      tier(0.78, 9.75, height);
    } else tier(1, 0, height);
    addRoofItems(this, poly, tris, height, rand, facadeType, x, z);
  }

  draw(night: boolean, materials?: MaterialLibrary, quality: Quality = "high", onModelReady?: () => void) {
    const group = new T.Group();
    const types: FacadeType[] = ["oldResidential", "plotted", "shopfront", "office"];
    for (const type of types) {
      const faces = this.facadeWalls[type];
      if (!faces.indices.length) continue;
      const map = facadeTexture(type, night, false);
      const emissiveMap = night ? facadeTexture(type, true, true) : undefined;
      const facade = materials
        ? materials.facade({ map, emissiveMap, night })
        : new T.MeshStandardMaterial({
            vertexColors: true,
            side: T.DoubleSide,
            map,
            ...(night && emissiveMap ? { emissive: 0xffffff, emissiveMap, emissiveIntensity: 1.45 } : {}),
          });
      group.add(faces.mesh(facade));
    }
    const roofMat = materials ? materials.roof() : new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
    if (this.roofs.indices.length) group.add(this.roofs.mesh(roofMat));

    const add = (data: Entry[], g: T.BufferGeometry, material: T.Material) => {
      if (!data.length) {
        g.dispose();
        material.dispose();
        return null;
      }
      const mesh = new T.InstancedMesh(g, material, data.length);
      const m = new T.Matrix4();
      const s = new T.Vector3();
      const c = new T.Color();
      data.forEach(([x, y, z, w, h, d, a, tint], i) => {
        mesh.setMatrixAt(i, m.makeRotationY(-a).scale(s.set(w, h, d)).setPosition(x, y, z));
        mesh.setColorAt(i, c.set(tint));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    let fallbackLimbs: T.InstancedMesh | null = null;
    if (this.branches.length) {
      fallbackLimbs = new T.InstancedMesh(
        new T.CylinderGeometry(0.45, 1, 1, 5),
        materials ? materials.foliage({ color: PALETTE.foliage.trunk }) : new T.MeshStandardMaterial({ color: PALETTE.foliage.trunk }),
        this.branches.length,
      );
      this.branches.forEach((m, i) => fallbackLimbs!.setMatrixAt(i, m));
      fallbackLimbs.castShadow = true;
      group.add(fallbackLimbs);
    }
    add(this.boxes, new T.BoxGeometry(), materials ? materials.roof({ vertexColors: false, side: T.FrontSide }) : new T.MeshStandardMaterial());
    const fallbackTrunks = add(
      this.trunks,
      new T.BoxGeometry(),
      materials ? materials.foliage({ flatShading: true }) : new T.MeshStandardMaterial({ flatShading: true }),
    );
    const fallbackLeaves = add(
      this.leaves,
      new T.DodecahedronGeometry(1, 0),
      materials ? materials.foliage({ flatShading: true }) : new T.MeshStandardMaterial({ flatShading: true }),
    );
    add(this.lights, new T.BoxGeometry(), materials ? materials.lamp({ hazed: true }) : new T.MeshBasicMaterial());

    // Asynchronously upgrade trees from dodecahedrons to instanced Blender tree GLBs.
    if (this.treeInstances.length && typeof window !== "undefined") {
      const lod = lodForQuality(quality);
      const byVariant: TreeInstance[][] = [[], [], [], []];
      for (const t of this.treeInstances) byVariant[t.variant].push(t);
      void Promise.all(TREE_MODELS.map((name) => loadModelParts(name, lod))).then((loaded) => {
        if (!group.parent) return; // scene already disposed
        if (!loaded.every((p): p is ModelParts => Boolean(p && p.paint && p.fixed))) return;
        const m = new T.Matrix4();
        const s = new T.Vector3();
        const c = new T.Color();
        byVariant.forEach((list, v) => {
          if (!list.length) return;
          const parts = loaded[v]!;
          const trunkMat = materials
            ? materials.foliage({ color: PALETTE.foliage.trunk, flatShading: false })
            : new T.MeshStandardMaterial({ color: PALETTE.foliage.trunk });
          const crownMat = materials
            ? materials.foliage({ flatShading: true })
            : new T.MeshStandardMaterial({ flatShading: true });
          const trunks = new T.InstancedMesh(parts.fixed!.clone(), trunkMat, list.length);
          const crowns = new T.InstancedMesh(parts.paint!.clone(), crownMat, list.length);
          list.forEach((tree, i) => {
            m.makeRotationY(tree.yaw).scale(s.setScalar(tree.r)).setPosition(tree.x, 0, tree.z);
            trunks.setMatrixAt(i, m);
            crowns.setMatrixAt(i, m);
            crowns.setColorAt(i, c.set(tree.color));
          });
          trunks.castShadow = trunks.receiveShadow = true;
          crowns.castShadow = crowns.receiveShadow = true;
          group.add(trunks, crowns);
        });
        // Hide fallback dodecahedron leaves, stick trunks & branches once GLB trees are mounted
        if (fallbackTrunks) fallbackTrunks.visible = false;
        if (fallbackLeaves) fallbackLeaves.visible = false;
        if (fallbackLimbs) fallbackLimbs.visible = false;
        onModelReady?.();
      });
    }

    return group;
  }
}
