import * as T from "three";
import { intersects, seedRandom, streetWidth, type Focus, type StreetPack } from "@/lib/cities/streets";
import { LotGrid, rectangle } from "@/lib/cities/lots";
import { indiaGate } from "./IndiaGate";
import { gateFocus } from "@/lib/cities/streets";
import { Blocks } from "./massing";
import { chainWays, clipRuns, offsetLine, type ShelterSpot } from "./winter";
import type { ShelterSection } from "@/lib/cold/dusib";

/** A located shelter in pack coordinates (metres, +x east, +z south). */
export type ShelterPoint = { id: string; point: [number, number]; section: ShelterSection };

function inside(ring: number[], x: number, z: number) {
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) hit = !hit;
  return hit;
}

const R = 400;
const SEED = 4242;

// Street texture in ground metres. Render the entire road surface pass before
// painting markings, so the pavement never cuts across a junction.
export function buildDistrict(pack: StreetPack, focus: Focus, night: boolean, shelterPoints: ShelterPoint[] = [], parkCentres: [number, number][] = []) {
  const gate = gateFocus(pack);
  const blocks = new Blocks(),
    lots = new LotGrid(R),
    traffic = new LotGrid(R),
    furniture = new LotGrid(R);
  const local = (p: number[]) => p.map((v, i) => v - (i % 2 ? focus.z : focus.x));
  const near = (p: number[]) => intersects(p, focus.x, focus.z, R);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext("2d")!;
  c.scale(2048 / (R * 2), 2048 / (R * 2));
  c.translate(R, R);
  // Winter ground: dry, dusty and pale under the haze.
  c.fillStyle = "#c4c8bf";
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
    c.fillStyle = "#9fae91";
    c.fill();
  }
  for (const p of pack.water.filter(near).map(local)) {
    lots.blockPolygon(p);
    furniture.blockPolygon(p);
    path(p);
    c.fillStyle = "#6f9fae";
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
    // Some mapped footprints cross the road itself (e.g. Shahi Road).
    // Reserve the moving lanes only, leaving kerbside frontages intact.
    if (w >= 7) traffic.blockLine(p, w * 0.5);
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
  // Shelters stand where DUSIB's map puts them: on the mapped footprint there,
  // or, with none, as DUSIB builds them (building, porta cabins or a tent) facing the street.
  const spots: ShelterSpot[] = [];
  const stalls: [number, number, number][] = [];
  const hosts = new Map<number[], ShelterSpot>();
  const buildings = pack.buildings.filter(([, p]) => near(p) && !traffic.overlaps(local(p)));
  for (const sh of shelterPoints) {
    let x = sh.point[0] - focus.x,
      z = sh.point[1] - focus.z;
    if (Math.hypot(x, z) > R - 45 || (focus.monument && Math.hypot(x, z) < 150)) continue;
    let best = Infinity,
      rx = x,
      rz = z + 1,
      rw = 6;
    for (const { p, w } of roads)
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2],
          az = p[i - 1],
          dx = p[i] - ax,
          dz = p[i + 1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(ax + t * dx - x, az + t * dz - z) - w / 2;
        if (d < best) [best, rx, rz, rw] = [d, ax + t * dx, az + t * dz, w];
      }
    const dl = Math.hypot(rx - x, rz - z) || 1;
    const nx = (rx - x) / dl,
      nz = (rz - z) / dl;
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
  for (const [height, p] of buildings) {
    const ring = local(p);
    if (focus.monument && gate && intersects(p, gate.x, gate.z, 20)) continue;
    const host = hosts.get(p);
    if (!host && spots.some((s) => !s.mapped && intersects(ring, s.x, s.z, 9))) continue;
    lots.blockPolygon(ring);
    furniture.blockPolygon(ring);
    const rand = seedRandom(SEED + Math.imul(p[0], 9791) + p[1]);
    const h = host ? Math.min(height || 7, 13) : height || 3.25 * (2 + Math.floor(rand() * (urban ? 6 : 4)));
    if (host) host.top = h;
    blocks.building(ring, h, rand, false, host ? ["#efc98f", "#f2e6cf"] : undefined);
    path(ring);
    c.strokeStyle = "#b1a893";
    c.lineWidth = 1.8;
    c.stroke();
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
          if (Math.hypot(x, z) > 260) continue;
          // Some pavement spots near the view hold a chai or street-food cart instead of a tree or lamp.
          if (rank <= 3 && Math.hypot(x, z) < 170 && rand() < 0.13 && furniture.claim(x, z, 2.6, 2.6, a)) {
            stalls.push([x, z, a + (side > 0 ? Math.PI : 0)]);
            continue;
          }
          if (!furniture.claim(x, z, 1.3, 1.3, a)) continue;
          if (rand() < 0.66) blocks.tree(x, z, 1.7 + rand() * 1.6, rand);
          else {
            blocks.box(x, 3.25, z, 0.16, 6.5, 0.16, a, "#3e4b51");
            const [px, pz] = pos(s, side * (w / 2 + 0.5));
            blocks.box(px, 6.5, pz, 0.18, 0.15, 2.25, a, "#46525a");
            blocks.box(px + side * v, 6.42, pz - side * u, 0.48, 0.16, 1, a, night ? "#ffd58a" : "#e2ded2", night);
            if (night) {
              // Sodium light pooling on the road under each lamp.
              const glow = c.createRadialGradient(px, pz, 0, px, pz, 9);
              glow.addColorStop(0, "rgba(255,196,110,0.55)");
              glow.addColorStop(1, "rgba(255,196,110,0)");
              c.fillStyle = glow;
              c.fillRect(px - 9, pz - 9, 18, 18);
            }
            if (rand() < 0.35) blocks.box(x + u, 0.39, z + v, 0.35, 0.78, 0.35, a, "#ae5343");
          }
        }
      }
    }
  }
  // Illustrative paths and groves only inside a named park. Leave mapped roads,
  // buildings and water clear. Seed by pack coordinates so trees stay put on pans.
  const walks: number[][] = [];
  const landscaped = new Set<number[]>();
  for (const [east, south] of parkCentres) {
    const x = east - focus.x, z = south - focus.z;
    const ring = parks.find(p => inside(p, x, z));
    if (!ring || landscaped.has(ring)) continue;
    landscaped.add(ring);
    c.save();
    path(ring);
    c.clip();
    const rand = seedRandom(SEED + Math.round(east) * 147 + Math.round(south));
    for (const radius of [38, 25, 14, 8]) {
      const loop: number[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = i * Math.PI / 32;
        const px = x + radius * Math.cos(a), pz = z + radius * 0.78 * Math.sin(a);
        if (!inside(ring, px, pz) || furniture.overlaps(rectangle(px,pz,5,5,0))) break;
        loop.push(px,pz);
      }
      if (loop.length !== 130) continue;
      line(loop, 3.6, "#899765");
      line(loop, 2.8, "#e5d4ad");
      furniture.blockLine(loop, 4);
      walks.push(loop);
      for (const side of [-1,1]) {
        const bz = z + side * (radius * 0.78 + 3);
        for (const bx of [x - 4, x + 4]) {
          if (!inside(ring,bx,bz) || !furniture.claim(bx,bz,2,0.6,0)) continue;
          blocks.box(bx,0.46,bz,2,0.15,0.56,0,"#955532");
          blocks.box(bx,0.79,bz+side*0.25,2,0.48,0.12,0,"#af7444");
          for (const leg of [-0.75,0.75]) blocks.box(bx+leg,0.21,bz,0.13,0.42,0.48,0,"#343f38");
        }
      }
      break;
    }
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
      const px = x + (i + rand()) * 13, pz = z + (j + rand()) * 13;
      const size = 2 + rand() * 2.6;
      if (Math.hypot(px-x,pz-z) < 12 || !inside(ring,px,pz) || !furniture.claim(px,pz,5,5,0)) continue;
      blocks.tree(px,pz,size,seedRandom(Math.round(east)+i*37+j));
      c.fillStyle = "#8da17e";
      c.beginPath();
      c.arc(px,pz,size*1.25,0,2*Math.PI);
      c.fill();
    }
    c.restore();
  }
  // Seed open-ground trees by district grid cell so a pan doesn't relocate the grove.
  const cell = 18;
  for (let i = Math.floor((focus.x - R) / cell); i * cell < focus.x + R; i++) {
    for (let j = Math.floor((focus.z - R) / cell); j * cell < focus.z + R; j++) {
      const rand = seedRandom(SEED + Math.imul(i, 9281) + j);
      const x = (i + rand()) * cell - focus.x, z = (j + rand()) * cell - focus.z;
      if (lots.claim(x, z, 4, 4, 0) && furniture.claim(x, z, 4, 4, 0)) blocks.tree(x, z, 2 + rand() * 3, rand);
    }
  }
  // Moving traffic keeps to the left, as in Delhi; people walk the pavements.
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
  const group = blocks.draw(night);
  if (monument) group.add(...monument.children.slice());
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const floor = new T.Mesh(new T.PlaneGeometry(2 * R, 2 * R), new T.MeshLambertMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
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
