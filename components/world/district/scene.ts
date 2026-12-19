import * as T from "three";
import { intersects, seedRandom, streetWidth, type Focus, type StreetPack } from "@/lib/cities/streets";
import { LotGrid, rectangle } from "@/lib/cities/lots";
import { indiaGate } from "./IndiaGate";
import { gateFocus } from "@/lib/cities/streets";
import { Blocks } from "./massing";

const R = 400;
const SEED = 4242;

// Street texture in ground metres. Render the entire road surface pass before
// painting markings, so the pavement never cuts across a junction.
export function buildDistrict(pack: StreetPack, focus: Focus, night: boolean) {
  const gate = gateFocus(pack);
  const blocks = new Blocks(),
    lots = new LotGrid(R),
    furniture = new LotGrid(R);
  const local = (p: number[]) => p.map((v, i) => v - (i % 2 ? focus.z : focus.x));
  const near = (p: number[]) => intersects(p, focus.x, focus.z, R);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext("2d")!;
  c.scale(2048 / (R * 2), 2048 / (R * 2));
  c.translate(R, R);
  c.fillStyle = "#c9c6aa";
  c.fillRect(-R, -R, R * 2, R * 2);
  c.lineJoin = c.lineCap = "round";
  function path(p: number[]) {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  }
  function line(p: number[], width: number, colour: string) {
    path(p);
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.stroke();
  }
  const parks = pack.green.filter(near).map(local);
  for (const p of parks) {
    lots.blockPolygon(p);
    path(p);
    c.fillStyle = "#9ac075";
    c.fill();
  }
  for (const p of pack.water.filter(near).map(local)) {
    lots.blockPolygon(p);
    furniture.blockPolygon(p);
    path(p);
    c.fillStyle = "#61b2c5";
    c.fill();
  }
  for (const p of pack.rail.filter(near).map(local)) {
    lots.blockLine(p, 8);
    furniture.blockLine(p, 6);
    line(p, 5, "#8c8479");
    c.setLineDash([1, 1]);
    line(p, 3, "#ccc6b7");
    c.setLineDash([]);
  }
  const roads = pack.roads.filter((r) => near(r[2])).map(([rank, , p]) => ({ rank, p: local(p), w: streetWidth(rank) }));
  const nodes = new Map<string, number>();
  const id = (x: number, z: number) => Math.round(x) + ":" + Math.round(z);
  for (const { p, w } of roads) {
    lots.blockLine(p, w + 4);
    furniture.blockLine(p, w);
    for (let i = 0; i < p.length; i += 2) {
      const key = id(p[i], p[i + 1]);
      nodes.set(key, (nodes.get(key) ?? 0) + (i === 0 || i === p.length - 2 ? 1 : 2));
    }
    line(p, w + 4, "#eee8d9");
  }
  for (const { p, w } of roads) line(p, w + 0.85, "#faf6e9");
  for (const { p, w } of roads) line(p, w, "#51555f");

  const monument = focus.monument ? indiaGate(blocks, night) : null;
  if (focus.monument) {
    c.fillStyle = "#84ab63";
    c.beginPath();
    c.arc(0, 0, 146, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#dbb998";
    c.fillRect(-148, -18, 296, 36);
    c.fillRect(-25, -142, 50, 284);
    c.fillStyle = "#f1d1aa";
    c.fillRect(-42, -37, 84, 74);
    lots.blockPolygon(rectangle(0, 0, 300, 300, 0));
    const random = seedRandom(SEED);
    for (const sign of [-1, 1])
      for (let i = -130; i <= 130; i += 10) {
        if (Math.abs(i) > 29) {
          blocks.tree(i, sign * (32 + random() * 12), 3.2 + random() * 2.4, random);
          blocks.box(i, 1.8, sign * 19, 0.14, 3.6, 0.14, 0, "#324441");
          blocks.box(i, 3.8, sign * 19, 0.48, 0.6, 0.48, 0, night ? "#fff4ae" : "#fff7dd", true);
          blocks.box(i, 0.36, sign * 21, 9.8, 0.72, 1.6, 0, "#577f41");
        }
      }
  }
  const urban = pack.id === "new-delhi" || pack.id === "central-delhi";
  for (const [height, p] of pack.buildings) {
    if (!near(p)) continue;
    const ring = local(p);
    if (focus.monument && gate && intersects(p, gate.x, gate.z, 20)) continue;
    lots.blockPolygon(ring);
    furniture.blockPolygon(ring);
    const rand = seedRandom(SEED + Math.imul(p[0], 9791) + p[1]);
    const h = height || 3.25 * (2 + Math.floor(rand() * (urban ? 6 : 4)));
    blocks.building(ring, h, rand);
    path(ring);
    c.strokeStyle = "#b1a893";
    c.lineWidth = 1.8;
    c.stroke();
  }
  const traffic = new LotGrid(R);
  function vehicle(x: number, z: number, a: number, bus: boolean, rand: () => number) {
    const u = Math.cos(a),
      v = Math.sin(a),
      w = bus ? 2.45 : 1.82,
      l = bus ? 9.6 : 4.2;
    if (!traffic.claim(x, z, l + 2, w, a)) return;
    const part = (s: number, t: number, y: number, L: number, H: number, W: number, col: string, lit = false) =>
      blocks.box(x + s * u - t * v, y, z + s * v + t * u, L, H, W, a, col, lit);
    const auto = !bus && rand() < 0.21;
    if (auto) {
      part(0, 0, 0.61, 2.55, 0.78, 1.45, "#238451");
      part(-0.15, 0, 1.28, 2.08, 0.69, 1.32, "#264137");
      part(-0.15, 0, 1.74, 2.25, 0.25, 1.48, "#f9bd32");
      part(-1.2, 0, 1.37, 0.14, 0.65, 1.39, "#efae20");
      for (const k of [-1, 1]) part(-0.8, k * 0.68, 0.29, 0.56, 0.58, 0.21, "#232632");
      part(1.06, 0, 0.29, 0.57, 0.58, 0.23, "#232632");
      return;
    }
    const paint = bus
      ? rand() < 0.5
        ? "#38a976"
        : "#d65b40"
      : ["#ebbc45", "#f6f4ea", "#cc4d37", "#367996", "#e0e5df"][Math.floor(rand() * 5)];
    part(0, 0, 0.65, l, 0.77, w, paint);
    part(-0.18, 0, bus ? 1.8 : 1.18, bus ? l - 0.21 : 2.45, bus ? 1.5 : 0.64, w - 0.1, "#254253");
    part(-0.18, 0, bus ? 2.64 : 1.55, bus ? l : 2.3, 0.16, w, paint);
    part(-l / 2 - 0.05, 0, 0.51, 0.12, 0.22, 0.57, "#f5c553");
    part(-l / 2 - 0.05, 0, 0.34, 0.13, 0.1, w, "#34373b");
    if (!bus)
      for (const k of [-1, 1]) {
        part(-0.3, k * w * 0.47, 1.22, 0.14, 0.62, 0.12, paint);
        part(0.91, k * w * 0.55, 1.14, 0.26, 0.13, 0.24, paint);
      }
    if (bus) for (let j = -4; j <= 4; j += 1.25) part(j, 0, 1.85, 0.1, 1.52, w, paint);
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) part(k * l * 0.32, s * w * 0.45, 0.34, 0.72, 0.68, 0.27, "#222731");
      part(l / 2, s * w * 0.34, 0.72, 0.09, 0.2, 0.4, "#ffedb5", true);
      part(-l / 2, s * w * 0.34, 0.7, 0.09, 0.18, 0.4, "#b4261e", true);
    }
  }
  for (const { p, w, rank } of roads) {
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2],
        az = p[i - 1],
        dx = p[i] - ax,
        dz = p[i + 1] - az,
        l = Math.hypot(dx, dz);
      if (l < 5 || !intersects([ax, az, p[i], p[i + 1]], 0, 0, R)) continue;
      const a = Math.atan2(dz, dx),
        u = dx / l,
        v = dz / l;
      if (focus.monument && Math.hypot(ax, az) < 147) continue;
      const pos = (s: number, t: number): [number, number] => [ax + s * u - t * v, az + s * v + t * u];
      const rand = seedRandom(SEED + Math.imul(Math.round(ax + focus.x), 9281) + Math.round(az + focus.z));
      if (w >= 7 && Math.hypot(ax, az) < 165) {
        for (let dist = 4.5; dist < l - 3; dist += 6) {
          const [xx, zz] = pos(dist, 0);
          blocks.box(xx, 0.033, zz, 2.95, 0.045, 0.18, a, "#fffbee");
        }
        for (const k of [-1, 1]) {
          const [xx, zz] = pos(l * 0.5, k * (w / 2 - 0.23));
          blocks.box(xx, 0.018, zz, l, 0.028, 0.13, a, "#fff4d4");
        }
      }
      const junction = (s: number) => {
        const [x, z] = pos(s, 0);
        return (nodes.get(id(x, z)) ?? 0) >= 3;
      };
      if (w >= 7 && l > 22) {
        for (const sign of [-1, 1]) {
          const s = sign === 1 ? 0 : l;
          if (!junction(s)) continue;
          const [x, z] = pos(s + sign * 9, 0);
          if (Math.hypot(x, z) < 150) {
            for (let k = -w / 2 + 0.55; k < w / 2 - 0.25; k += 0.95) {
              const [xx, zz] = pos(s + sign * 9, k);
              blocks.box(xx, 0.065, zz, 2.7, 0.05, 0.5, a, "#fffcf0");
            }
            continue;
          }
          c.save();
          c.translate(x, z);
          c.rotate(a);
          c.fillStyle = "#fffaf1";
          for (let k = -w / 2 + 0.45; k < w / 2 - 0.3; k += 0.96) c.fillRect(-1.35, k, 2.7, 0.5);
          c.fillRect(sign * 2.25, -w / 2, 0.3, w);
          c.restore();
        }
      }
      // Infill follows the actual street tangent. The occupancy test rejects
      // plots overlapping existing footprints, water, parks, rail or roads.
      for (const side of [-1, 1]) {
        for (let s = 8; s < l - 5; s += 14 + rand() * 6) {
          const width = 9 + rand() * 8,
            depth = 10 + rand() * 9;
          const [x, z] = pos(s, side * (w / 2 + 3.6 + depth / 2));
          if (rank <= 3 && lots.claim(x, z, width, depth, a)) {
            const tower = urban && rank <= 2 && rand() < 0.23;
            const height = 3.25 * (tower ? 8 + Math.floor(rand() * 6) : 2 + Math.floor(rand() * 4));
            const rect = rectangle(x, z, width, depth, a);
            furniture.blockPolygon(rect);
            blocks.building(rect, height, rand, true);
          }
        }
        for (let s = 6; s < l - 3; s += 12 + rand() * 6) {
          const [x, z] = pos(s, side * (w / 2 + 1.55));
          if (Math.hypot(x, z) > 260 || !furniture.claim(x, z, 1.3, 1.3, a)) continue;
          if (rand() < 0.66) blocks.tree(x, z, 1.7 + rand() * 1.6, rand);
          else {
            blocks.box(x, 3.25, z, 0.16, 6.5, 0.16, a, "#3e4b51");
            const [px, pz] = pos(s, side * (w / 2 + 0.5));
            blocks.box(px, 6.5, pz, 0.18, 0.15, 2.25, a, "#46525a");
            blocks.box(px + side * v, 6.42, pz - side * u, 0.48, 0.16, 1, a, night ? "#ffe9ac" : "#e2ded2", night);
            if (rand() < 0.35) blocks.box(x + u, 0.39, z + v, 0.35, 0.78, 0.35, a, "#ae5343");
          }
        }
        if (w >= 7)
          for (let s = 12 + rand() * 16; s < l - 9; s += 20 + rand() * 22) {
            const [x, z] = pos(s, side * w * 0.24);
            if (Math.hypot(x, z) < 220) vehicle(x, z, a + (side > 0 ? Math.PI : 0), w > 9 && rand() < 0.22, rand);
          }
      }
    }
  }
  const rand = seedRandom(SEED);
  for (let i = 0; i < 1700; i++) {
    const x = (rand() - 0.5) * R * 1.85,
      z = (rand() - 0.5) * R * 1.85;
    if (lots.claim(x, z, 4, 4, 0) && furniture.claim(x, z, 4, 4, 0)) blocks.tree(x, z, 2 + rand() * 3, rand);
  }
  const group = blocks.draw(night);
  if (monument) group.add(...monument.children.slice());
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const floor = new T.Mesh(new T.PlaneGeometry(2 * R, 2 * R), new T.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  return group;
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
