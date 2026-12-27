import * as T from "three";
import { seedRandom } from "../../../lib/cities/random";
import { PALETTE, type MaterialLibrary, type Quality } from "./look";
import { loadModelParts, lodForQuality, type ModelLod, type ModelName, type ModelParts } from "./models";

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

const SHOP_WORDS = ["मेडिकल", "SWEETS", "चाय", "MOBILE", "किराना", "TAILOR", "ढाबा", "ELECTRICALS", "साड़ी", "HARDWARE"];

/**
 * LOOK: wall textures for the four Delhi archetypes, painted at 128 px per 3.1 m
 * bay. The bottom row is the ground floor. Night windows are painted into the
 * day map and the light map together so they always line up.
 */
function facadeTextures(type: FacadeType, night: boolean, size: number) {
  const W = PALETTE.windows;
  const make = (fill: string, px: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(px / 512, px / 512);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 512, 512);
    return { canvas, ctx };
  };
  const day = make("#ffffff", size);
  const glow = night ? make("#000000", 512) : null;
  const c = day.ctx;
  const offset = type === "oldResidential" ? 11 : type === "plotted" ? 29 : type === "shopfront" ? 47 : 73;
  const rect = (x: number, y: number, w: number, h: number, colour: string) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  };
  const streak = (x: number, y: number, w: number, h: number, strength: number) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `${W.stain}${strength})`);
    g.addColorStop(1, `${W.stain}0)`);
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
  };

  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const rand = seedRandom(4242 + offset * 97 + i * 131 + j * 17);
      for (let k = 0; k < 3; k++) rand();
      const pick = <V,>(list: readonly V[]) => list[Math.floor(rand() * list.length)];
      const x = i * 64;
      const y = j * 64;
      const ground = j === 7;
      const lit = night && rand() < (type === "office" ? 0.2 : ground && type === "shopfront" ? 0.62 : 0.3);
      const tone = rand();
      const light = type === "office" ? (tone < 0.7 ? W.litTube : W.litWarm) : tone < 0.5 ? W.litWarm : tone < 0.72 ? W.litTube : W.litDim;
      const kind = rand();

      /** Glass, or a lit room with a brighter top where the bulb hangs. */
      const pane = (px: number, py: number, w: number, h: number, glass: string) => {
        rect(px, py, w, h, glass);
        const sheen = c.createLinearGradient(px, py, px + w, py + h);
        sheen.addColorStop(0, "rgba(210,220,224,0.26)");
        sheen.addColorStop(0.5, "rgba(210,220,224,0.03)");
        c.fillStyle = sheen;
        c.fillRect(px, py, w, h);
        if (lit && glow) {
          const g = glow.ctx.createLinearGradient(0, py, 0, py + h);
          g.addColorStop(0, light);
          g.addColorStop(1, "#000000");
          glow.ctx.globalAlpha = 0.55 + tone * 0.45;
          glow.ctx.fillStyle = g;
          glow.ctx.fillRect(px, py, w, h * 1.35 > h ? h : h * 1.35);
          glow.ctx.globalAlpha = 1;
        }
        rect(px, py, w, 2.2, "rgba(20,18,16,0.55)");
      };
      const block = (px: number, py: number, w: number, h: number, colour: string) => {
        rect(px, py, w, h, colour);
        if (glow) {
          glow.ctx.fillStyle = "#000000";
          glow.ctx.fillRect(px, py, w, h);
        }
      };
      const grill = (px: number, py: number, w: number, h: number) => {
        for (let k = 3.5; k < w; k += 4.5) block(px + k, py, 0.7, h, W.grill);
        block(px, py + h / 2, w, 0.7, W.grill);
      };
      const cooler = (px: number, py: number) => {
        rect(px + 1, py + 9, 13, 4, "rgba(30,26,22,0.4)");
        block(px, py, 13, 9, W.acUnit);
        block(px + 2, py + 1.5, 6.5, 6.5, W.acFan);
        streak(px + 3, py + 9, 5, 26, 0.3);
      };

      // Floor slab line, paint patches and rain streaks
      rect(x, y, 64, 2.4, "rgba(60,50,40,0.28)");
      rect(x, y + 2.4, 64, 1.2, "rgba(255,255,255,0.35)");
      if (rand() < 0.35) rect(x + rand() * 40, y + 6 + rand() * 30, 10 + rand() * 16, 8 + rand() * 18, "rgba(120,104,84,0.13)");
      if (rand() < 0.5) streak(x + rand() * 58, y + 2, 2 + rand() * 5, 26 + rand() * 34, 0.16);

      if (type === "office") {
        const glass = pick(W.officeGlass);
        if (ground) {
          rect(x, y + 4, 64, 60, W.recess);
          pane(x + 3, y + 10, 58, 48, glass);
          rect(x + 31, y + 10, 2, 48, W.frame);
          rect(x, y, 5, 64, W.officeSpandrel);
        } else {
          rect(x, y, 64, 64, W.officeSpandrel);
          pane(x + 1, y + 15, 30, 34, glass);
          pane(x + 33, y + 15, 30, 34, kind < 0.3 ? pick(W.officeGlass) : glass);
          if (kind > 0.6) rect(x + 1, y + 15, 30, 8 + rand() * 18, "rgba(214,208,194,0.55)"); // blinds
          rect(x, y + 13, 64, 2.4, "rgba(40,36,32,0.5)");
          rect(x, y + 49, 64, 1.8, "rgba(255,255,255,0.45)");
          streak(x + 6, y + 51, 50, 13, 0.16);
          if (rand() < 0.16) cooler(x + 8, y + 52);
        }
      } else if (ground && type === "shopfront") {
        const board = pick(W.signBoards);
        const dark = board === W.signBoards[2] || board === W.signBoards[4];
        rect(x + 1, y + 2, 62, 15, board);
        c.fillStyle = dark ? W.signTextDark : W.signTextLight;
        c.font = "bold 11px sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(pick(SHOP_WORDS), x + 32, y + 10, 56);
        if (glow && lit) {
          glow.ctx.globalAlpha = 0.5;
          glow.ctx.drawImage(day.canvas, ((x + 1) * size) / 512, ((y + 2) * size) / 512, (62 * size) / 512, (15 * size) / 512, x + 1, y + 2, 62, 15);
          glow.ctx.globalAlpha = 1;
        }
        rect(x, y + 17, 64, 3, "rgba(25,20,16,0.6)");
        if (kind < 0.45 && !lit) {
          rect(x + 4, y + 20, 56, 44, W.shutter);
          for (let k = 22; k < 63; k += 3) rect(x + 4, y + k, 56, 1, W.shutterLine);
        } else {
          pane(x + 4, y + 20, 56, 44, W.recess);
          for (let row = 0; row < 3; row++)
            for (let k = 0; k < 8; k++) rect(x + 6 + k * 6.7, y + 27 + row * 11 + rand() * 2, 5, 6 + rand() * 3, pick(W.cloth));
        }
        rect(x, y + 17, 4, 47, "rgba(255,255,255,0.25)");
      } else if (ground) {
        streak(x, y + 64, 64, -34, 0.4); // rising damp
        if (kind < 0.35) {
          rect(x + 8, y + 12, 48, 52, W.gate);
          for (let k = 12; k < 54; k += 5) rect(x + k, y + 14, 1.2, 50, W.grill);
          rect(x + 8, y + 36, 48, 1.6, W.acFan);
        } else if (kind < 0.6) {
          rect(x + 20, y + 16, 26, 48, W.frame);
          rect(x + 22, y + 18, 22, 46, W.door);
          rect(x + 16, y + 12, 34, 3, W.slab);
        } else {
          rect(x + 11, y + 15, 42, 32, W.frame);
          pane(x + 13, y + 17, 38, 28, pick(W.glass));
          grill(x + 13, y + 17, 38, 28);
          streak(x + 11, y + 48, 42, 14, 0.25);
        }
      } else if (kind < (type === "plotted" ? 0.42 : 0.26)) {
        // Recessed balcony with a railing, a door and often washing
        rect(x + 3, y + 8, 58, 50, W.recess);
        pane(x + 9, y + 15, 20, 41, pick(W.glass));
        pane(x + 36, y + 18, 18, 22, pick(W.glass));
        rect(x + 3, y + 8, 58, 6, "rgba(15,12,10,0.45)");
        if (rand() < 0.55) for (let k = 0; k < 5; k++) if (rand() < 0.75) block(x + 7 + k * 10.5, y + 26, 8, 10 + rand() * 9, pick(W.cloth));
        const solid = rand() < 0.4;
        if (solid) block(x + 2, y + 42, 60, 17, W.band);
        else for (let k = 3; k < 61; k += 3.4) block(x + k, y + 41, 0.9, 17, W.grill);
        block(x + 2, y + 40, 60, 2, W.slab);
        block(x, y + 58, 64, 4, W.slab);
        streak(x + 4, y + 62, 56, 2, 0.4);
      } else if (type === "oldResidential" && kind > 0.92) {
        // Plaster gone, brick showing
        rect(x + 6, y + 10, 52, 44, W.brick);
        for (let k = 10; k < 54; k += 4) rect(x + 6, y + k, 52, 0.8, "rgba(222,206,184,0.5)");
        pane(x + 20, y + 18, 24, 28, pick(W.glass));
      } else {
        const wide = type !== "oldResidential";
        const wx = x + (wide ? 9 : 15);
        const w = wide ? 46 : 34;
        rect(wx - 2.5, y + 14, w + 5, 35, W.frame);
        pane(wx, y + 16, w, 30, pick(W.glass));
        if (rand() < 0.45) rect(wx, y + 16, w * (0.3 + rand() * 0.3), 30, pick(W.curtain));
        if (!wide && rand() < 0.55) {
          const paint = pick(W.shutterPaint);
          block(wx - 9, y + 15, 9, 32, paint);
          block(wx + w, y + 15, 9, 32, paint);
        } else grill(wx, y + 16, w, 30);
        rect(wx + w / 2 - 0.8, y + 16, 1.6, 30, W.frame);
        // Chajja over the window, sill below with a dirt run
        rect(wx - 6, y + 9, w + 12, 4, W.slab);
        rect(wx - 6, y + 13, w + 12, 3.4, "rgba(25,20,16,0.42)");
        rect(wx - 4, y + 49, w + 8, 2.6, W.slab);
        streak(wx - 2, y + 51.6, w + 4, 12, 0.3);
        if (rand() < 0.34) cooler(x + (wide ? 44 : 47), y + 50);
      }
      if (rand() < 0.22) {
        rect(x + 61, y, 1.8, 64, W.pipe);
        rect(x + 62.8, y, 1.4, 64, "rgba(30,26,22,0.25)");
      }
    }
  }
  // Slack cable runs across the lower floors
  if (type !== "office") {
    c.strokeStyle = "rgba(28,26,24,0.6)";
    c.lineWidth = 0.8;
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(i * 128, 446 - k * 2.4);
        c.quadraticCurveTo(i * 128 + 64, 452 + k * 2, (i + 1) * 128, 446 - k * 2.4);
        c.stroke();
      }
  }

  const texture = (canvas: HTMLCanvasElement) => {
    const t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: texture(day.canvas), emissiveMap: glow ? texture(glow.canvas) : undefined };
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
  if (Math.hypot(cx, cz) >= 215 || Math.abs(T.ShapeUtils.area(poly)) < 55) return;
  const area = ([i, j, k]: number[]) => Math.abs(T.ShapeUtils.area([poly[i], poly[j], poly[k]]));
  const tri = tris.reduce((a, b) => (area(a) > area(b) ? a : b));
  if (area(tri) <= 25) return;
  const corners = tri.map((i) => poly[i]);
  /** A point kept well inside the largest roof triangle. */
  const spot = (): [number, number] => {
    const w = [0.35 + rand(), 0.35 + rand(), 0.35 + rand()];
    const sum = w[0] + w[1] + w[2];
    return [
      corners.reduce((t, p, i) => t + (p.x * w[i]) / sum, 0),
      corners.reduce((t, p, i) => t + (p.y * w[i]) / sum, 0),
    ];
  };
  const eq = PALETTE.roofEquipment;
  const turn = Math.atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x);
  const [rx, rz] = spot();
  if (facadeType === "office") {
    blocks.box(rx, height + 1.2, rz, 4.6, 2.4, 3.4, turn, eq.stairBlock);
    blocks.box(rx, height + 2.45, rz, 4.9, 0.16, 3.7, turn, eq.stairCap);
    for (let i = 0; i < 5; i++) {
      const [x, z] = spot();
      blocks.box(x, height + 0.5, z, 1.3, 1, 0.8, turn, eq.dish);
    }
    return;
  }
  // Stair head (mumty), black Sintex-style tanks on a stand, and stored odds and ends
  if (rand() < 0.75) {
    blocks.box(rx, height + 1.15, rz, 2.6, 2.3, 2.2, turn, eq.stairBlock);
    blocks.box(rx, height + 2.36, rz, 3, 0.14, 2.6, turn, eq.stairCap);
  }
  const tanks = 1 + Math.floor(rand() * 3);
  const [tx, tz] = spot();
  for (let i = 0; i < tanks; i++) {
    const x = tx + Math.cos(turn) * i * 1.45;
    const z = tz + Math.sin(turn) * i * 1.45;
    blocks.box(x, height + 0.3, z, 1.2, 0.6, 1.2, turn, eq.stairBlock);
    blocks.drum(x, height + 1.25, z, 0.58, 1.3, rand() < 0.75 ? eq.tankBlack : eq.waterTank);
  }
  for (let i = Math.floor(rand() * 5); i > 0; i--) {
    const [x, z] = spot();
    const h = 0.3 + rand() * 0.6;
    blocks.box(x, height + h / 2, z, 0.6 + rand() * 1.4, h, 0.5 + rand(), turn, eq.clutter[Math.floor(rand() * eq.clutter.length)]);
  }
}

type Entry = [number, number, number, number, number, number, number, string];
type TreeInstance = { x: number; z: number; r: number; yaw: number; color: string; variant: 0 | 1 | 2 | 3 };

const TREE_DETAIL_M = 105;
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
  private drums: Entry[] = [];
  private trunks: Entry[] = [];
  private branches: T.Matrix4[] = [];
  private leaves: Entry[] = [];
  private lights: Entry[] = [];
  private treeInstances: TreeInstance[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, a: number, c: string, glow = false) {
    (glow ? this.lights : this.boxes).push([x, y, z, w, h, d, a, c]);
  }

  drum(x: number, y: number, z: number, r: number, h: number, c: string) {
    this.drums.push([x, y, z, r, h, r, 0, c]);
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
    // Cosmetic choices use their own sequence, so detail level never shifts the layout
    const deco = seedRandom(Math.floor(rand() * 1e9));
    // Keeps painted shop signs readable from the street whichever way the footprint was drawn
    const flip = T.ShapeUtils.area(poly) > 0;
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
        const wall = (mesh: Faces, lo: number, hi: number, c: T.Color, u: number, v0: number, v: number) => {
          const k = mesh.points.length / 3;
          const [ua, ub] = flip ? [phase + u, phase] : [phase, phase + u];
          mesh.vertex(a.x, lo, a.y, c, ua, v0);
          mesh.vertex(b.x, lo, b.y, c, ub, v0);
          mesh.vertex(b.x, hi, b.y, c, ub, v0 + v);
          mesh.vertex(a.x, hi, a.y, c, ua, v0 + v);
          mesh.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
        };
        const rows = Math.max(1, Math.round((h - base) / 3.25));
        wall(targetWalls, base, h, color, Math.max(1, Math.round(len / 3.1)) / 8, Math.round(base / 3.25) / 8, rows / 8);
        wall(this.roofs, h, h + 0.75, trim, 0, 0, 0);
        if (len > 5 && Math.abs(x) < 145 && Math.abs(z) < 145) {
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          this.box((a.x + b.x) / 2, h + 0.75, (a.y + b.y) / 2, len + 0.12, 0.19, 0.32, angle, PALETTE.roofParapetTrim);
          // Outward direction of this wall
          let nx = -Math.sin(angle);
          let nz = Math.cos(angle);
          if (nx * ((a.x + b.x) / 2 - x) + nz * ((a.y + b.y) / 2 - z) < 0) [nx, nz] = [-nx, -nz];
          const along = (t: number, out: number): [number, number] => [a.x + (b.x - a.x) * t + nx * out, a.y + (b.y - a.y) * t + nz * out];
          if (!base && len > 8 && deco() < (facadeType === "shopfront" ? 0.6 : 0.12)) {
            const [ax, az] = along(0.5, 0.75);
            this.box(ax, 2.72, az, len * 0.85, 0.1, 1.5, angle, PALETTE.awnings[Math.floor(deco() * PALETTE.awnings.length)]);
          }
          if (facadeType !== "office" && len > 6 && Math.hypot(x, z) < 130) {
            // Projecting balconies and hoardings on the nearest streets
            const t = 0.3 + deco() * 0.4;
            const wide = Math.min(len * 0.5, 5.5);
            const step = (h - base) / rows;
            const stack = deco() < 0.55;
            for (let f = 1; f < rows; f++) {
              if (stack) {
                const [px, pz] = along(t, 0.55);
                this.box(px, base + f * step + 0.02, pz, wide, 0.14, 1.1, angle, PALETTE.windows.slab);
                const [rx, rz] = along(t, 1.06);
                this.box(rx, base + f * step + 0.55, rz, wide, 0.9, 0.07, angle, PALETTE.windows.band);
              } else if (deco() < 0.3) {
                const [px, pz] = along(0.15 + deco() * 0.7, 0.2);
                this.box(px, base + f * step + 0.7, pz, 0.85, 0.6, 0.4, angle, PALETTE.windows.acUnit);
              }
            }
            if (facadeType === "shopfront" && rows > 1 && deco() < 0.4) {
              const [px, pz] = along(0.1 + deco() * 0.8, 0.6);
              const boards = PALETTE.windows.signBoards;
              this.box(px, base + step + 1.3, pz, 0.12, 2.3, 1.1, angle, boards[Math.floor(deco() * boards.length)]);
            }
          }
        }
      }
    };
    if (tower && floors > 6) {
      tier(1, 0, 9.75);
      tier(0.78, 9.75, height);
    } else tier(1, 0, height);
    addRoofItems(this, poly, tris, height, deco, facadeType, x, z);
  }

  draw(night: boolean, materials?: MaterialLibrary, quality: Quality = "high", onModelReady?: () => void) {
    const group = new T.Group();
    const types: FacadeType[] = ["oldResidential", "plotted", "shopfront", "office"];
    for (const type of types) {
      const faces = this.facadeWalls[type];
      if (!faces.indices.length) continue;
      const { map, emissiveMap } = facadeTextures(type, night, quality === "low" ? 512 : 1024);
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
    add(this.drums, new T.CylinderGeometry(1, 1, 1, 12), materials ? materials.roof({ vertexColors: false, side: T.FrontSide }) : new T.MeshStandardMaterial());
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
      // Detailed trees around the view centre, light ones beyond
      const lods: { lod: ModelLod; within: (t: TreeInstance) => boolean }[] =
        lod === "far"
          ? [{ lod: "far", within: () => true }]
          : [
              { lod: "near", within: (t) => Math.hypot(t.x, t.z) < TREE_DETAIL_M },
              { lod: "far", within: (t) => Math.hypot(t.x, t.z) >= TREE_DETAIL_M },
            ];
      const sets = lods.flatMap(({ lod: level, within }) =>
        TREE_MODELS.map((name, v) => ({ name, level, list: this.treeInstances.filter((t) => t.variant === v && within(t)) })),
      );
      void Promise.all(sets.map(({ name, level }) => loadModelParts(name, level))).then((loaded) => {
        if (!group.parent) return; // scene already disposed
        if (!loaded.every((p): p is ModelParts => Boolean(p && p.paint && p.fixed))) return;
        const m = new T.Matrix4();
        const s = new T.Vector3();
        const c = new T.Color();
        sets.forEach(({ list }, k) => {
          if (!list.length) return;
          const parts = loaded[k]!;
          const trunkMat = materials
            ? materials.foliage({ color: PALETTE.foliage.trunk, flatShading: false, vertexColors: true })
            : new T.MeshStandardMaterial({ color: PALETTE.foliage.trunk });
          const crownMat = materials
            ? materials.foliage({ flatShading: false, vertexColors: true })
            : new T.MeshStandardMaterial({ vertexColors: true });
          crownMat.side = T.DoubleSide;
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
