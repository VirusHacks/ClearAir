import * as T from "three";
import { intersects, seedRandom, streetWidth, type Focus, type StreetPack } from "@/lib/cities/streets";
import { LotGrid, rectangle } from "@/lib/cities/lots";
import { indiaGate } from "./IndiaGate";
import { gateFocus } from "@/lib/cities/streets";
import { Blocks, chooseFacadeType } from "./massing";
import { chainWays, clipRuns, offsetLine, type ShelterSpot } from "./winter";
import type { ShelterSection } from "@/lib/cold/dusib";
import { PALETTE, type MaterialLibrary, type Quality } from "./look";

/** A located shelter in pack coordinates (metres, +x east, +z south). */
export type ShelterPoint = { id: string; point: [number, number]; section: ShelterSection };

function inside(ring: number[], x: number, z: number) {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) hit = !hit;
  return hit;
}

function polygonArea(ring: number[]) {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  }
  return Math.abs(sum) * 0.5;
}

const R = 400;
const DETAIL_R = 120; // 240 m detail patch around view centre
const DETAIL_PX = 2400; // 10.0 cm per pixel (meets <=10 cm/px spec)
const SEED = 4242;

type GroundDrawData = {
  parks: number[][];
  waters: number[][];
  rails: number[][];
  roads: { rank: number; p: number[]; w: number }[];
  monument: boolean;
  buildingRings: number[][];
  parkLoops: { ring: number[]; loop: number[] }[];
  parkShadows: { ring: number[]; x: number; z: number; r: number }[];
  farCrosswalks: { x: number; z: number; a: number; w: number; sign: number }[];
};

/** Tileable soft noise, used to break up flat paint with dust, wear and dry grass. */
function mottleTile(seed: number, cells: number) {
  const n = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const c = canvas.getContext("2d")!;
  const img = c.createImageData(n, n);
  const rand = seedRandom(seed);
  const octaves = [cells, cells * 2, cells * 5].map((k) => ({ k, v: Array.from({ length: k * k }, rand) }));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let sum = 0;
      octaves.forEach(({ k, v }, o) => {
        const fx = (x / n) * k;
        const fy = (y / n) * k;
        const i = Math.floor(fx);
        const j = Math.floor(fy);
        const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
        const w = (fy - j) ** 2 * (3 - 2 * (fy - j));
        const at = (a: number, b: number) => v[(b % k) * k + (a % k)];
        sum += ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w) * [0.5, 0.3, 0.2][o];
      });
      const d = (sum - 0.5) * 2.6;
      const k = (y * n + x) * 4;
      img.data[k] = img.data[k + 1] = d > 0 ? 255 : 0;
      img.data[k + 2] = d > 0 ? 235 : 0;
      img.data[k + 3] = Math.min(255, Math.abs(d) * 200);
    }
  c.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Shared ground canvas painter used for both the 800 m base texture and the
 * 240 m (10 cm/px) detail patch so colours match identically with zero seam.
 */
function paintGroundCanvas(data: GroundDrawData, halfExtent: number, px: number, highDetail: boolean) {
  const G = PALETTE.ground;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const c = canvas.getContext("2d")!;
  const toMetres = () => c.setTransform(px / (halfExtent * 2), 0, 0, px / (halfExtent * 2), px / 2, px / 2);
  toMetres();
  c.lineJoin = c.lineCap = "round";

  const path = (p: number[]) => {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  };
  const line = (p: number[], width: number, colour: string, dash?: number[]) => {
    path(p);
    c.strokeStyle = colour;
    c.lineWidth = width;
    if (dash) {
      c.lineCap = "butt";
      c.setLineDash(dash);
    }
    c.stroke();
    c.setLineDash([]);
    c.lineCap = "round";
  };
  // `metres` is the size of one noise tile on the ground
  const mottle = (tile: HTMLCanvasElement, metres: number, alpha: number) => {
    const pattern = c.createPattern(tile, "repeat")!;
    pattern.setTransform(new DOMMatrix().scale(metres / tile.width));
    c.globalAlpha = alpha;
    c.fillStyle = pattern;
    c.fillRect(-halfExtent, -halfExtent, halfExtent * 2, halfExtent * 2);
    c.globalAlpha = 1;
  };
  const broad = mottleTile(11, 5);
  const fine = mottleTile(23, 16);
  const grass = (outline: () => void, colour: string) => {
    c.save();
    outline();
    c.fillStyle = colour;
    c.fill();
    c.clip();
    // Dry winter patches, then blade-scale variation
    const rand = seedRandom(77);
    for (let i = 0; i < 260; i++) {
      const x = (rand() - 0.5) * 2 * halfExtent;
      const z = (rand() - 0.5) * 2 * halfExtent;
      const r = (0.03 + rand() * 0.07) * halfExtent;
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      const tone = G.grassPatch[Math.floor(rand() * G.grassPatch.length)];
      g.addColorStop(0, tone + "88");
      g.addColorStop(1, tone + "00");
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    }
    mottle(fine, 9, 0.22);
    c.restore();
  };

  c.fillStyle = G.base;
  c.fillRect(-halfExtent, -halfExtent, halfExtent * 2, halfExtent * 2);
  for (const p of data.parks) grass(() => path(p), G.park);
  for (const p of data.waters) {
    path(p);
    c.fillStyle = G.water;
    c.fill();
  }
  for (const p of data.rails) {
    line(p, 5, G.railBed);
    line(p, 3, G.railTies, [0.35, 0.65]);
  }

  // Dirt gathers at the foot of walls
  for (const ring of data.buildingRings) for (const w of [5, 3, 1.4]) line([...ring, ring[0], ring[1]], w, G.grime);

  for (const { p, w } of data.roads) line(p, w + 4.4, G.grime);
  for (const { p, w } of data.roads) line(p, w + 4, G.pavement);
  if (highDetail) for (const { p, w } of data.roads) if (w >= 5) line(p, w + 4, G.pavementJoint, [0.07, 1.13]);
  for (const { p, w } of data.roads) line(p, w + 0.7, G.kerb);
  // Painted black and white kerb stones on the main roads
  if (highDetail) for (const { p, w } of data.roads) if (w >= 9) line(p, w + 0.7, G.kerbDark, [1, 1]);
  for (const { p, w } of data.roads) line(p, w, G.asphalt);
  for (const { p, w } of data.roads) {
    c.save();
    // Dust along the gutters, bare tyre tracks in the lanes
    c.globalAlpha = 0.5;
    line(p, w, G.roadDust);
    c.globalAlpha = 1;
    line(p, w - 0.9, G.asphalt);
    if (w >= 7)
      for (const lane of [-0.24, 0.24])
        for (const wheel of [-0.75, 0.75]) line(offsetLine(p, w * lane + wheel), 0.55, G.asphaltWorn);
    c.restore();
  }
  if (highDetail) {
    const rand = seedRandom(311);
    for (const { p, w } of data.roads)
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i - 2];
        const dz = p[i + 1] - p[i - 1];
        const l = Math.hypot(dx, dz);
        for (let s = rand() * 30; s < l; s += 14 + rand() * 40) {
          c.save();
          c.translate(p[i - 2] + (dx * s) / l, p[i - 1] + (dz * s) / l);
          c.rotate(Math.atan2(dz, dx));
          c.fillStyle = G.asphaltPatch;
          c.fillRect(0, (rand() - 0.5) * (w - 2.5), 1.2 + rand() * 4, 0.7 + rand() * 1.1);
          c.restore();
        }
      }
  }

  if (data.monument) {
    const circle = (r: number) => () => {
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
    };
    grass(circle(146), G.monumentLawn);
    const paving = (x: number, z: number, w: number, d: number, tile: number) => {
      // Trodden earth where lawn meets stone
      c.fillStyle = G.grime;
      for (const e of [2.2, 1.2, 0.5]) c.fillRect(x - e, z - e, w + 2 * e, d + 2 * e);
      c.fillStyle = tile > 3 ? G.monumentPath : G.monumentPlaza;
      c.fillRect(x, z, w, d);
      c.fillStyle = G.monumentJoint;
      for (let i = x; i <= x + w; i += tile) c.fillRect(i - 0.07, z, 0.14, d);
      for (let j = z; j <= z + d; j += tile) c.fillRect(x, j - 0.07, w, 0.14);
    };
    c.save();
    circle(146)();
    c.clip();
    paving(-148, -16, 296, 32, 4);
    paving(-13, -142, 26, 284, 4);
    c.restore();
    // Round stone forecourt with paved rings
    for (const [r, colour] of [[45.5, G.grime], [44, G.kerb], [43.4, G.monumentPlaza], [31, G.monumentPath], [29.6, G.monumentPlaza]] as const) {
      circle(r)();
      c.fillStyle = colour;
      c.fill();
    }
    c.strokeStyle = G.monumentJoint;
    c.lineWidth = 0.14;
    for (let r = 4; r < 43; r += 3) {
      circle(r)();
      c.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24;
      c.beginPath();
      c.moveTo(16 * Math.cos(a), 16 * Math.sin(a));
      c.lineTo(43 * Math.cos(a), 43 * Math.sin(a));
      c.stroke();
    }
  }

  for (const cw of data.farCrosswalks) {
    c.save();
    c.translate(cw.x, cw.z);
    c.rotate(cw.a);
    c.fillStyle = G.crosswalk;
    for (let k = -cw.w / 2 + 0.45; k < cw.w / 2 - 0.3; k += 0.96) c.fillRect(-1.35, k, 2.7, 0.5);
    c.fillRect(cw.sign * 2.25, -cw.w / 2, 0.3, cw.w);
    c.restore();
  }

  for (const { ring, loop } of data.parkLoops) {
    c.save();
    path(ring);
    c.clip();
    line(loop, 3.6, G.parkPathEdge);
    line(loop, 2.8, G.parkPath);
    c.restore();
  }
  // Bare, shaded earth under park trees
  for (const { ring, x, z, r } of data.parkShadows) {
    c.save();
    path(ring);
    c.clip();
    const g = c.createRadialGradient(x, z, 0, x, z, r * 1.5);
    g.addColorStop(0, "rgba(70,58,40,0.42)");
    g.addColorStop(1, "rgba(70,58,40,0)");
    c.fillStyle = g;
    c.fillRect(x - r * 1.5, z - r * 1.5, r * 3, r * 3);
    c.restore();
  }

  mottle(broad, 120, 0.12);
  mottle(fine, 26, 0.06);
  if (highDetail) mottle(fine, 3.2, 0.07);

  if (highDetail) {
    // Feather outer 14 m of the 120 m detail patch smoothly to alpha=0 so there is no visible seam.
    c.save();
    c.globalCompositeOperation = "destination-in";
    const mask = c.createRadialGradient(0, 0, halfExtent - 16, 0, 0, halfExtent);
    mask.addColorStop(0, "rgba(255,255,255,1)");
    mask.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = mask;
    c.fillRect(-halfExtent, -halfExtent, halfExtent * 2, halfExtent * 2);
    c.restore();
  }

  return canvas;
}

/** Sodium light on the ground at night, as an emissive map so it glows without bleaching the paving. */
function paintLampLight(lamps: [number, number][], halfExtent: number, px: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, px, px);
  c.setTransform(px / (halfExtent * 2), 0, 0, px / (halfExtent * 2), px / 2, px / 2);
  c.globalCompositeOperation = "lighter";
  const tone = PALETTE.lamps.sodiumPool;
  for (const [x, z] of lamps) {
    const r = 13;
    const g = c.createRadialGradient(x, z, 0, x, z, r);
    // LOOK: soft falloff of one street lamp
    g.addColorStop(0, `rgba(${tone},0.34)`);
    g.addColorStop(0.25, `rgba(${tone},0.21)`);
    g.addColorStop(0.6, `rgba(${tone},0.06)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, z - r, r * 2, r * 2);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// Street texture in ground metres. Render the entire road surface pass before
// painting markings, so the pavement never cuts across a junction.
export function buildDistrict(
  pack: StreetPack,
  focus: Focus,
  night: boolean,
  shelterPoints: ShelterPoint[] = [],
  parkCentres: [number, number][] = [],
  materials?: MaterialLibrary,
  quality: Quality = "high",
  onModelReady?: () => void,
) {
  const G = PALETTE.ground;
  const L = PALETTE.lamps;
  const gate = gateFocus(pack);
  const blocks = new Blocks();
  const lots = new LotGrid(R);
  const traffic = new LotGrid(R);
  const furniture = new LotGrid(R);
  const local = (p: number[]) => p.map((v, i) => v - (i % 2 ? focus.z : focus.x));
  const near = (p: number[]) => intersects(p, focus.x, focus.z, R);

  const parks = pack.green.filter(near).map(local);
  for (const p of parks) lots.blockPolygon(p);
  const waters = pack.water.filter(near).map(local);
  for (const p of waters) {
    lots.blockPolygon(p);
    furniture.blockPolygon(p);
  }
  const rails = pack.rail.filter(near).map(local);
  for (const p of rails) {
    lots.blockLine(p, 8);
    furniture.blockLine(p, 6);
  }

  const roads = pack.roads.filter((r) => near(r[2])).map(([rank, , p]) => ({ rank, p: local(p), w: streetWidth(rank) }));
  const nodes = new Map<string, number>();
  const id = (x: number, z: number) => Math.round(x) + ":" + Math.round(z);
  for (const { p, w } of roads) {
    if (w >= 7) traffic.blockLine(p, w * 0.5);
    lots.blockLine(p, w + 4);
    furniture.blockLine(p, w);
    for (let i = 0; i < p.length; i += 2) {
      const key = id(p[i], p[i + 1]);
      nodes.set(key, (nodes.get(key) ?? 0) + (i === 0 || i === p.length - 2 ? 1 : 2));
    }
  }

  // Build spatial grid of pack roads (pack coordinates) so nearest road rank is invariant to camera pan.
  const roadGrid = new Map<string, number>();
  const rCell = 60;
  for (const [rank, , pts] of pack.roads) {
    if (!near(pts)) continue;
    for (let i = 0; i < pts.length; i += 2) {
      const gx = Math.floor(pts[i] / rCell);
      const gz = Math.floor(pts[i + 1] / rCell);
      const key = `${gx}:${gz}`;
      const prev = roadGrid.get(key);
      if (prev === undefined || rank < prev) roadGrid.set(key, rank);
    }
  }
  const nearestRoadRank = (packX: number, packZ: number) => {
    const gx = Math.floor(packX / rCell);
    const gz = Math.floor(packZ / rCell);
    let best = 4;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const r = roadGrid.get(`${gx + dx}:${gz + dz}`);
        if (r !== undefined && r < best) best = r;
      }
    }
    return best;
  };

  const lamps: [number, number][] = [];
  const monument = focus.monument ? indiaGate(blocks, night, materials) : null;
  if (focus.monument) {
    lots.blockPolygon(rectangle(0, 0, 300, 300, 0));
    const random = seedRandom(SEED);
    for (const sign of [-1, 1])
      for (let i = -130; i <= 130; i += 10) {
        if (Math.abs(i) > 29) {
          blocks.tree(i, sign * (32 + random() * 12), 3.2 + random() * 2.4, random);
          blocks.box(i, 1.8, sign * 19, 0.14, 3.6, 0.14, 0, G.monumentLampPost);
          blocks.box(i, 3.8, sign * 19, 0.48, 0.6, 0.48, 0, night ? G.monumentLampNight : G.monumentLampDay, true);
          if (night) lamps.push([i, sign * 19]);
          blocks.box(i, 0.36, sign * 21, 9.8, 0.72, 1.6, 0, G.monumentHedge);
        }
      }
  }

  const spots: ShelterSpot[] = [];
  const stalls: [number, number, number][] = [];
  const hosts = new Map<number[], ShelterSpot>();
  const buildings = pack.buildings.filter(([, p]) => near(p) && !traffic.overlaps(local(p)));
  for (const sh of shelterPoints) {
    let x = sh.point[0] - focus.x;
    let z = sh.point[1] - focus.z;
    if (Math.hypot(x, z) > R - 45 || (focus.monument && Math.hypot(x, z) < 150)) continue;
    let best = Infinity;
    let rx = x;
    let rz = z + 1;
    let rw = 6;
    for (const { p, w } of roads)
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2];
        const az = p[i - 1];
        const dx = p[i] - ax;
        const dz = p[i + 1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(ax + t * dx - x, az + t * dz - z) - w / 2;
        if (d < best) [best, rx, rz, rw] = [d, ax + t * dx, az + t * dz, w];
      }
    const dl = Math.hypot(rx - x, rz - z) || 1;
    const nx = (rx - x) / dl;
    const nz = (rz - z) / dl;
    const angle = Math.atan2(-nx, nz);
    const host = buildings.find(([, p]) => inside(local(p), x, z))?.[1];
    if (host) {
      const spot = { id: sh.id, section: sh.section, x, z, angle, mapped: true, top: 8, front: Math.max(2, dl - rw / 2 - 1.4) };
      hosts.set(host, spot);
      spots.push(spot);
      continue;
    }
    const front = sh.section === "porta-cabin" ? 3.4 : 6.2;
    const gap = dl - rw / 2 - front - 1.6;
    if (gap < 0) {
      x += nx * gap;
      z += nz * gap;
    }
    const top = sh.section === "porta-cabin" ? 3 : sh.section === "building" || sh.section === "temporary" ? 7 : 5.8;
    spots.push({ id: sh.id, section: sh.section, x, z, angle, mapped: false, top, front });
    const plot = rectangle(x, z, 21, 2 * front + 1, angle);
    lots.blockPolygon(plot);
    furniture.blockPolygon(plot);
  }

  const urban = pack.id === "new-delhi" || pack.id === "central-delhi";
  const buildingRings: number[][] = [];
  for (const [height, p] of buildings) {
    const ring = local(p);
    if (focus.monument && gate && intersects(p, gate.x, gate.z, 20)) continue;
    const host = hosts.get(p);
    if (!host && spots.some((s) => !s.mapped && intersects(ring, s.x, s.z, 9))) continue;
    lots.blockPolygon(ring);
    furniture.blockPolygon(ring);
    const seedVal = Math.abs(Math.imul(Math.round(p[0]), 9791) + Math.round(p[1]));
    const rand = seedRandom(SEED + Math.imul(p[0], 9791) + p[1]);
    const h = host ? Math.min(height || 7, 13) : height || 3.25 * (2 + Math.floor(rand() * (urban ? 6 : 4)));
    if (host) host.top = h;
    const facadeType = chooseFacadeType({
      districtId: pack.id,
      roadRank: nearestRoadRank(p[0], p[1]),
      footprintArea: polygonArea(p),
      height: h,
      seed: seedVal,
    });
    blocks.building(ring, h, rand, false, host ? PALETTE.walls.shelterHost : undefined, facadeType);
    buildingRings.push(ring);
  }

  const farCrosswalks: GroundDrawData["farCrosswalks"] = [];
  for (const { p, w, rank } of roads) {
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2];
      const az = p[i - 1];
      const dx = p[i] - ax;
      const dz = p[i + 1] - az;
      const l = Math.hypot(dx, dz);
      if (l < 5 || !intersects([ax, az, p[i], p[i + 1]], 0, 0, R)) continue;
      const a = Math.atan2(dz, dx);
      const u = dx / l;
      const v = dz / l;
      if (focus.monument && Math.hypot(ax, az) < 147) continue;
      const pos = (s: number, t: number): [number, number] => [ax + s * u - t * v, az + s * v + t * u];
      const seedVal = Math.abs(Math.imul(Math.round(ax + focus.x), 9281) + Math.round(az + focus.z));
      const rand = seedRandom(SEED + Math.imul(Math.round(ax + focus.x), 9281) + Math.round(az + focus.z));
      const junction = (s: number) => {
        const [x, z] = pos(s, 0);
        return (nodes.get(id(x, z)) ?? 0) >= 3;
      };
      if (w >= 7 && Math.hypot(ax, az) < 165) {
        for (let dist = 4.5; dist < l - 3; dist += 6) {
          const [xx, zz] = pos(dist, 0);
          blocks.box(xx, 0.02, zz, 2.6, 0.03, 0.14, a, G.laneDash);
        }
        // Edge lines and raised kerbs stop short of junctions
        const from = junction(0) ? w / 2 + 4 : 0;
        const to = l - (junction(l) ? w / 2 + 4 : 0);
        if (to - from > 1)
          for (const k of [-1, 1]) {
            const [xx, zz] = pos((from + to) / 2, k * (w / 2 - 0.35));
            blocks.box(xx, 0.018, zz, to - from, 0.028, 0.1, a, G.laneEdge);
            if (Math.hypot(ax, az) > 120) continue;
            const [kx, kz] = pos((from + to) / 2, k * (w / 2 + 0.21));
            blocks.box(kx, 0.07, kz, to - from, 0.14, 0.42, a, G.kerb);
          }
      }
      if (w >= 7 && l > 22) {
        for (const sign of [-1, 1]) {
          const s = sign === 1 ? 0 : l;
          if (!junction(s)) continue;
          const [x, z] = pos(s + sign * 9, 0);
          if (Math.hypot(x, z) < 150) {
            for (let k = -w / 2 + 0.55; k < w / 2 - 0.25; k += 0.95) {
              const [xx, zz] = pos(s + sign * 9, k);
              blocks.box(xx, 0.02, zz, 2.7, 0.03, 0.46, a, G.crosswalk);
            }
            continue;
          }
          farCrosswalks.push({ x, z, a, w, sign });
        }
      }
      for (const side of [-1, 1]) {
        for (let s = 8; s < l - 5; s += 14 + rand() * 6) {
          const width = 9 + rand() * 8;
          const depth = 10 + rand() * 9;
          const [x, z] = pos(s, side * (w / 2 + 3.6 + depth / 2));
          if (rank <= 3 && lots.claim(x, z, width, depth, a)) {
            const tower = urban && rank <= 2 && rand() < 0.23;
            const height = 3.25 * (tower ? 8 + Math.floor(rand() * 6) : 2 + Math.floor(rand() * 4));
            const rect = rectangle(x, z, width, depth, a);
            furniture.blockPolygon(rect);
            const facadeType = chooseFacadeType({
              districtId: pack.id,
              roadRank: rank,
              footprintArea: width * depth,
              height,
              seed: seedVal + Math.round(s),
            });
            blocks.building(rect, height, rand, true, undefined, facadeType);
          }
        }
        for (let s = 6; s < l - 3; s += 12 + rand() * 6) {
          const [x, z] = pos(s, side * (w / 2 + 1.55));
          if (Math.hypot(x, z) > 260) continue;
          if (rank <= 3 && Math.hypot(x, z) < 170 && rand() < 0.13 && furniture.claim(x, z, 2.6, 2.6, a)) {
            stalls.push([x, z, a + (side > 0 ? Math.PI : 0)]);
            continue;
          }
          if (!furniture.claim(x, z, 1.3, 1.3, a)) continue;
          if (rand() < 0.66) blocks.tree(x, z, 1.7 + rand() * 1.6, rand);
          else {
            blocks.box(x, 3.25, z, 0.16, 6.5, 0.16, a, L.pole);
            const [px, pz] = pos(s, side * (w / 2 + 0.5));
            blocks.box(px, 6.5, pz, 0.18, 0.15, 2.25, a, L.arm);
            blocks.box(px + side * v, 6.42, pz - side * u, 0.48, 0.16, 1, a, night ? L.bulbNight : L.bulbDay, night);
            if (night) lamps.push([px, pz]);
            if (rand() < 0.35) blocks.box(x + u, 0.39, z + v, 0.35, 0.78, 0.35, a, L.bin);
          }
        }
      }
    }
  }

  const walks: number[][] = [];
  const landscaped = new Set<number[]>();
  const parkLoops: GroundDrawData["parkLoops"] = [];
  const parkShadows: GroundDrawData["parkShadows"] = [];
  for (const [east, south] of parkCentres) {
    const x = east - focus.x;
    const z = south - focus.z;
    const ring = parks.find((p) => inside(p, x, z));
    if (!ring || landscaped.has(ring)) continue;
    landscaped.add(ring);
    const rand = seedRandom(SEED + Math.round(east) * 147 + Math.round(south));
    for (const radius of [38, 25, 14, 8]) {
      const loop: number[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i * Math.PI) / 32;
        const px = x + radius * Math.cos(a);
        const pz = z + radius * 0.78 * Math.sin(a);
        if (!inside(ring, px, pz) || furniture.overlaps(rectangle(px, pz, 5, 5, 0))) break;
        loop.push(px, pz);
      }
      if (loop.length !== 130) continue;
      parkLoops.push({ ring, loop });
      furniture.blockLine(loop, 4);
      walks.push(loop);
      for (const side of [-1, 1]) {
        const bz = z + side * (radius * 0.78 + 3);
        for (const bx of [x - 4, x + 4]) {
          if (!inside(ring, bx, bz) || !furniture.claim(bx, bz, 2, 0.6, 0)) continue;
          blocks.box(bx, 0.46, bz, 2, 0.15, 0.56, 0, G.benchWood);
          blocks.box(bx, 0.79, bz + side * 0.25, 2, 0.48, 0.12, 0, G.benchBack);
          for (const leg of [-0.75, 0.75]) blocks.box(bx + leg, 0.21, bz, 0.13, 0.42, 0.48, 0, G.benchLeg);
        }
      }
      break;
    }
    for (let i = -9; i <= 9; i++)
      for (let j = -9; j <= 9; j++) {
        const px = x + (i + rand()) * 13;
        const pz = z + (j + rand()) * 13;
        const size = 2 + rand() * 2.6;
        if (Math.hypot(px - x, pz - z) < 12 || !inside(ring, px, pz) || !furniture.claim(px, pz, 5, 5, 0)) continue;
        blocks.tree(px, pz, size, seedRandom(Math.round(east) + i * 37 + j));
        parkShadows.push({ ring, x: px, z: pz, r: size });
      }
  }

  const cell = 18;
  for (let i = Math.floor((focus.x - R) / cell); i * cell < focus.x + R; i++) {
    for (let j = Math.floor((focus.z - R) / cell); j * cell < focus.z + R; j++) {
      const rand = seedRandom(SEED + Math.imul(i, 9281) + j);
      const x = (i + rand()) * cell - focus.x;
      const z = (j + rand()) * cell - focus.z;
      if (lots.claim(x, z, 4, 4, 0) && furniture.claim(x, z, 4, 4, 0)) blocks.tree(x, z, 2 + rand() * 3, rand);
    }
  }

  const lanes: { pts: number[]; bus: boolean }[] = [];
  const widths = [...new Set(roads.map((r) => r.w))];
  for (const w of widths) {
    for (const line of chainWays(roads.filter((r) => r.w === w).map((r) => r.p))) {
      if (w >= 7)
        for (const side of [-1, 1]) {
          const lane = offsetLine(line, side * w * 0.24);
          for (const run of clipRuns(side < 0 ? lane : reverseLine(lane), 270)) {
            if (focus.monument && run.some((v, i) => i % 2 === 0 && Math.hypot(v, run[i + 1]) < 150)) continue;
            lanes.push({ pts: run, bus: w > 9 });
          }
        }
      for (const side of [-1, 1]) {
        const walk = offsetLine(line, side * (w >= 7 ? w / 2 + 0.9 : w / 2 - 0.4));
        for (const run of clipRuns(walk, 170)) {
          if (focus.monument && run.some((v, i) => i % 2 === 0 && Math.hypot(v, run[i + 1]) < 150)) continue;
          walks.push(run);
        }
      }
    }
  }

  const group = blocks.draw(night, materials, quality, onModelReady);
  if (monument) group.add(...monument.children.slice());

  const groundData: GroundDrawData = {
    parks,
    waters,
    rails,
    roads,
    monument: Boolean(focus.monument),
    buildingRings,
    parkLoops,
    parkShadows,
    farCrosswalks,
  };

  const lampLight = night && lamps.length ? paintLampLight(lamps, R, 1024) : undefined;
  const nearLight = night && lamps.length ? paintLampLight(lamps, DETAIL_R, 512) : undefined;

  // 800 m base ground canvas
  const baseCanvas = paintGroundCanvas(groundData, R, 2048, false);
  const tex = new T.CanvasTexture(baseCanvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const floorMat = materials ? materials.ground({ map: tex, emissiveMap: lampLight }) : new T.MeshStandardMaterial({ map: tex, roughness: 0.96 });
  const floor = new T.Mesh(new T.PlaneGeometry(2 * R, 2 * R), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // 240 m high-detail ground patch (10 cm/pixel) within 120 m of view centre, radially feathered for zero seam.
  const detailCanvas = paintGroundCanvas(groundData, DETAIL_R, DETAIL_PX, true);
  const detailTex = new T.CanvasTexture(detailCanvas);
  detailTex.colorSpace = T.SRGBColorSpace;
  detailTex.anisotropy = 8;
  const detailMat = materials
    ? materials.ground({ map: detailTex, emissiveMap: nearLight, transparent: true, depthWrite: false })
    : new T.MeshStandardMaterial({ map: detailTex, transparent: true, depthWrite: false, roughness: 0.96 });
  detailMat.polygonOffset = true;
  detailMat.polygonOffsetFactor = -1;
  detailMat.polygonOffsetUnits = -1;
  const detailFloor = new T.Mesh(new T.PlaneGeometry(2 * DETAIL_R, 2 * DETAIL_R), detailMat);
  detailFloor.rotation.x = -Math.PI / 2;
  detailFloor.position.y = 0.01;
  detailFloor.receiveShadow = true;
  group.add(detailFloor);

  return { group, lanes, walks, spots, stalls };
}

function reverseLine(p: number[]) {
  const r: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i], p[i + 1]);
  return r;
}

export function disposeDistrict(group: T.Group) {
  for (const obj of group.children) {
    if (!(obj instanceof T.Mesh)) continue;
    obj.geometry.dispose();
    const m = obj.material;
    m.map?.dispose();
    m.emissiveMap?.dispose();
    m.dispose();
    if (obj instanceof T.InstancedMesh) obj.dispose();
  }
}
