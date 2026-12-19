import * as T from "three";
import { seedRandom } from "@/lib/cities/random";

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
  const c = canvas.getContext("2d")!,
    rand = seedRandom(4242);
  c.fillStyle = emission ? "#000" : "#fff";
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * 64,
        y = j * 64;
      const lit = night && rand() < 0.42;
      if (emission) {
        if (lit) {
          c.fillStyle = "#ffce81";
          c.fillRect(x + 10, y + 15, 44, 32);
        }
      } else {
        c.fillStyle = "#b9b6af";
        c.fillRect(x, y, 64, 4);
        c.fillStyle = "#e3ded6";
        c.fillRect(x + 6, y + 11, 52, 42);
        c.fillStyle = lit ? "#ffe0aa" : rand() > 0.4 ? "#405769" : "#627e88";
        c.fillRect(x + 9, y + 14, 46, 33);
        c.fillStyle = "#192d3f";
        c.fillRect(x + 9, y + 14, 46, 5);
        c.fillStyle = "#9caaa7";
        c.fillRect(x + 31, y + 15, 2, 32);
        c.fillStyle = "#f7f5ea";
        c.fillRect(x + 6, y + 47, 52, 4);
        c.fillStyle = "#a7a3a0";
        c.fillRect(x + 5, y + 51, 54, 3);
      }
    }
  const t = new T.CanvasTexture(canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const walls = ["#f6e1bc", "#e3a77f", "#f4ebe1", "#b5d0ca", "#e4ba98", "#f8e0bc", "#e5c2bb", "#d4c8b7", "#ffecd6", "#adbecf"];
const roof = ["#ddd1bb", "#ced1c4", "#d4b293", "#ede4d0", "#ced5d8"];
type Entry = [number, number, number, number, number, number, number, string];
export class Blocks {
  private walls = new Faces();
  private roofs = new Faces();
  private boxes: Entry[] = [];
  private leaves: Entry[] = [];
  private lights: Entry[] = [];
  box(x: number, y: number, z: number, w: number, h: number, d: number, a: number, c: string, glow = false) {
    (glow ? this.lights : this.boxes).push([x, y, z, w, h, d, a, c]);
  }
  tree(x: number, z: number, r: number, rand: () => number) {
    this.box(x, r * 0.84, z, 0.32, r * 1.7, 0.32, 0, "#624437");
    const k = rand(),
      c = k < 0.3 ? "#508252" : k < 0.65 ? "#739740" : "#3e7353";
    this.leaves.push(
      [x, r * 1.85, z, r, r * 1.22, r, rand() * 5, c],
      [x + r * 0.48, r * 1.58, z + r * 0.33, r * 0.74, r * 0.81, r * 0.76, rand() * 5, c],
    );
  }
  building(path: number[], height: number, rand: () => number, tower = false) {
    const n = path.length / 2;
    if (n < 3) return;
    const poly: T.Vector2[] = [];
    let x = 0,
      z = 0;
    for (let j = 0; j < path.length; j += 2) {
      poly.push(new T.Vector2(path[j], path[j + 1]));
      x += path[j] / n;
      z += path[j + 1] / n;
    }
    const tris = T.ShapeUtils.triangulateShape(poly, []);
    if (!tris.length) return;
    const color = new T.Color(walls[Math.floor(rand() * walls.length)]);
    const top = new T.Color(roof[Math.floor(rand() * roof.length)]);
    const trim = color.clone().multiplyScalar(0.76);
    const floors = Math.max(1, Math.round(height / 3.25));
    const phase = Math.floor(rand() * 8) / 8;
    const tier = (scale: number, base: number, h: number) => {
      const ring = poly.map((p) => new T.Vector2(x + (p.x - x) * scale, z + (p.y - z) * scale));
      const offset = this.roofs.points.length / 3;
      for (const p of ring) this.roofs.vertex(p.x, h, p.y, top);
      for (const [a, b, c] of tris) this.roofs.indices.push(offset + c, offset + b, offset + a);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length],
          len = a.distanceTo(b);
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
          this.box((a.x + b.x) / 2, h + 0.48, (a.y + b.y) / 2, len + 0.12, 0.19, 0.32, angle, "#f6ecda");
          if (!base && len > 8 && rand() < 0.45) {
            this.box((a.x + b.x) / 2, 3, (a.y + b.y) / 2, len * 0.85, 0.32, 2.1, angle, rand() < 0.5 ? "#b8573a" : "#28655f");
          }
        }
      }
    };
    if (tower && floors > 6) {
      tier(1, 0, 9.75);
      tier(0.78, 9.75, height);
    } else tier(1, 0, height);
    if (Math.hypot(x, z) < 215 && rand() < 0.66 && T.ShapeUtils.area(poly) ** 2 > 6500) {
      // A concave footprint may have an external centroid. Place equipment
      // well inside the largest roof triangle instead.
      const area = ([i, j, k]: number[]) => Math.abs(T.ShapeUtils.area([poly[i], poly[j], poly[k]]));
      const tri = tris.reduce((a, b) => (area(a) > area(b) ? a : b));
      const [a, b, c] = tri.map((i) => poly[i]);
      const rx = (a.x + b.x + c.x) / 3,
        rz = (a.y + b.y + c.y) / 3;
      if (area(tri) > 25) {
        this.box(rx, height + 0.65, rz, 2.4, 1.3, 1.9, 0, "#ada99e");
        this.box(rx, height + 1.4, rz, 2.58, 0.2, 2.05, 0, "#eeeae1");
        if (rand() < 0.55) this.box(rx, height + 2, rz, 1.12, 1.1, 1.12, 0, "#40505a");
      }
    }
  }
  draw(night: boolean) {
    const group = new T.Group();
    const facade = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      map: windows(night, false),
      ...(night ? { emissive: 0xffffff, emissiveMap: windows(true, true), emissiveIntensity: 1.65 } : {}),
    });
    group.add(this.walls.mesh(facade), this.roofs.mesh(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
    const add = (data: Entry[], g: T.BufferGeometry, material: T.Material) => {
      const mesh = new T.InstancedMesh(g, material, data.length);
      const m = new T.Matrix4(),
        s = new T.Vector3(),
        c = new T.Color();
      data.forEach(([x, y, z, w, h, d, a, tint], i) => {
        mesh.setMatrixAt(
          i,
          m
            .makeRotationY(-a)
            .scale(s.set(w, h, d))
            .setPosition(x, y, z),
        );
        mesh.setColorAt(i, c.set(tint));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    };
    add(this.boxes, new T.BoxGeometry(), new T.MeshLambertMaterial());
    add(this.leaves, new T.DodecahedronGeometry(1, 0), new T.MeshLambertMaterial({ flatShading: true }));
    add(this.lights, new T.BoxGeometry(), new T.MeshBasicMaterial());
    return group;
  }
}
