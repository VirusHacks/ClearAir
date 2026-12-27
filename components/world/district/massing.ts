import * as T from "three";
import { seedRandom } from "@/lib/cities/random";
import { PALETTE, type MaterialLibrary } from "./look";

// A single indexed mesh for the facades and another for roofs. Windows,
// lintels and floor bands repeat in facade space, never as individual meshes.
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

function windows(night: boolean, emission: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const rand = seedRandom(4242);
  const W = PALETTE.windows;
  c.fillStyle = emission ? "#000000" : "#ffffff";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * 64;
      const y = j * 64;
      const lit = night && rand() < 0.42;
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
  const t = new T.CanvasTexture(canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const WALL_PALETTE = [
  ...PALETTE.walls.oldResidential,
  ...PALETTE.walls.plotted,
];

type Entry = [number, number, number, number, number, number, number, string];

export class Blocks {
  private walls = new Faces();
  private roofs = new Faces();
  private boxes: Entry[] = [];
  private branches: T.Matrix4[] = [];
  private leaves: Entry[] = [];
  private lights: Entry[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, a: number, c: string, glow = false) {
    (glow ? this.lights : this.boxes).push([x, y, z, w, h, d, a, c]);
  }

  tree(x: number, z: number, r: number, rand: () => number) {
    this.box(x, r * 0.84, z, 0.32, r * 1.7, 0.32, 0, PALETTE.foliage.trunk);
    const k = rand();
    const crowns = PALETTE.foliage.crowns;
    const c = k < 0.28 ? crowns[0] : k < 0.55 ? crowns[1] : k < 0.82 ? crowns[2] : crowns[3];
    const yaw = rand() * 5;
    const tilt = rand() * 5;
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
      [x, r * 1.85, z, r, r * 1.22, r, yaw, c],
      [x + r * 0.48, r * 1.58, z + r * 0.33, r * 0.74, r * 0.81, r * 0.76, tilt, c],
    );
  }

  building(path: number[], height: number, rand: () => number, tower = false, paint?: [wall: string, roof: string]) {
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
    const color = new T.Color(paint?.[0] ?? WALL_PALETTE[Math.floor(rand() * WALL_PALETTE.length)]);
    const top = new T.Color(paint?.[1] ?? PALETTE.roofs[Math.floor(rand() * PALETTE.roofs.length)]);
    const trim = color.clone().multiplyScalar(0.76);
    const floors = Math.max(1, Math.round(height / 3.25));
    const phase = Math.floor(rand() * 8) / 8;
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
        wall(this.walls, base, h, color, Math.max(1, Math.round(len / 3.1)) / 8, Math.max(1, Math.round((h - base) / 3.25)) / 8);
        wall(this.roofs, h, h + 0.48, trim, 0, 0);
        if (len > 5 && Math.abs(x) < 145 && Math.abs(z) < 145) {
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          this.box((a.x + b.x) / 2, h + 0.48, (a.y + b.y) / 2, len + 0.12, 0.19, 0.32, angle, PALETTE.roofParapetTrim);
          if (!base && len > 8 && rand() < 0.45) {
            this.box((a.x + b.x) / 2, 3, (a.y + b.y) / 2, len * 0.85, 0.32, 2.1, angle, PALETTE.awnings[Math.floor(rand() * 2)]);
          }
        }
      }
    };
    if (tower && floors > 6) {
      tier(1, 0, 9.75);
      tier(0.78, 9.75, height);
    } else tier(1, 0, height);
    if (Math.hypot(x, z) < 215 && rand() < 0.66 && T.ShapeUtils.area(poly) ** 2 > 6500) {
      const area = ([i, j, k]: number[]) => Math.abs(T.ShapeUtils.area([poly[i], poly[j], poly[k]]));
      const tri = tris.reduce((a, b) => (area(a) > area(b) ? a : b));
      const [a, b, c] = tri.map((i) => poly[i]);
      const rx = (a.x + b.x + c.x) / 3;
      const rz = (a.y + b.y + c.y) / 3;
      if (area(tri) > 25) {
        this.box(rx, height + 0.65, rz, 2.4, 1.3, 1.9, 0, PALETTE.roofEquipment.stairBlock);
        this.box(rx, height + 1.4, rz, 2.58, 0.2, 2.05, 0, PALETTE.roofEquipment.stairCap);
        if (rand() < 0.55) this.box(rx, height + 2, rz, 1.12, 1.1, 1.12, 0, PALETTE.roofEquipment.waterTank);
      }
    }
  }

  draw(night: boolean, materials?: MaterialLibrary) {
    const group = new T.Group();
    const map = windows(night, false);
    const emissiveMap = night ? windows(true, true) : undefined;
    const facade = materials
      ? materials.facade({ map, emissiveMap, night })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          map,
          ...(night && emissiveMap ? { emissive: 0xffffff, emissiveMap, emissiveIntensity: 1.45 } : {}),
        });
    const roofMat = materials ? materials.roof() : new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
    group.add(this.walls.mesh(facade), this.roofs.mesh(roofMat));
    const add = (data: Entry[], g: T.BufferGeometry, material: T.Material) => {
      if (!data.length) {
        g.dispose();
        material.dispose();
        return;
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
    };
    if (this.branches.length) {
      const limbs = new T.InstancedMesh(
        new T.CylinderGeometry(0.45, 1, 1, 5),
        materials ? materials.foliage({ color: PALETTE.foliage.trunk }) : new T.MeshStandardMaterial({ color: PALETTE.foliage.trunk }),
        this.branches.length,
      );
      this.branches.forEach((m, i) => limbs.setMatrixAt(i, m));
      limbs.castShadow = true;
      group.add(limbs);
    }
    add(this.boxes, new T.BoxGeometry(), materials ? materials.roof({ vertexColors: false, side: T.FrontSide }) : new T.MeshStandardMaterial());
    add(this.leaves, new T.DodecahedronGeometry(1, 0), materials ? materials.foliage({ flatShading: true }) : new T.MeshStandardMaterial({ flatShading: true }));
    add(this.lights, new T.BoxGeometry(), materials ? materials.lamp({ hazed: true }) : new T.MeshBasicMaterial());
    return group;
  }
}
