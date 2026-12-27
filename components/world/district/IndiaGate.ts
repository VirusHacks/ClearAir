import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { seedRandom } from "@/lib/cities/random";
import { LANDMARK_NAMES } from "@/lib/plan/copy";
import { PALETTE, type MaterialLibrary } from "./look";

const STONE_TILE_M = 12;

/** LOOK: dressed sandstone, 0.75 m courses with uneven blocks, joints and weathering. */
function stoneTexture() {
  const n = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const c = canvas.getContext("2d")!;
  const rand = seedRandom(1931);
  const course = n / 16;
  for (let row = 0; row < 16; row++) {
    const block = n / 8;
    for (let k = 0; k < 9; k++) {
      const x = (k - (row % 2) / 2) * block;
      // The half blocks at each end are one stone, so the tile repeats cleanly
      const tone = 226 + Math.floor((k === 8 ? 0.5 : rand()) * 26);
      c.fillStyle = `rgb(${tone},${tone - 3},${tone - 8})`;
      c.fillRect(x, row * course, block, course);
      c.fillStyle = "rgba(70,48,30,0.34)";
      c.fillRect(x, row * course, 2, course);
    }
    c.fillStyle = "rgba(70,48,30,0.38)";
    c.fillRect(0, row * course, n, 2);
    c.fillStyle = "rgba(255,250,240,0.25)";
    c.fillRect(0, row * course + 2, n, 2);
  }
  for (let i = 0; i < 70; i++) {
    const x = rand() * n;
    const y = rand() * n;
    const h = 40 + rand() * 190;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `rgba(66,48,34,${0.05 + rand() * 0.09})`);
    g.addColorStop(1, "rgba(66,48,34,0)");
    c.fillStyle = g;
    c.fillRect(x, y, 5 + rand() * 26, h);
  }
  const t = new T.CanvasTexture(canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function inscriptionTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 384;
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const carve = (text: string, x: number, y: number, font: string) => {
    c.font = font;
    c.fillStyle = "rgba(255,240,214,0.5)";
    c.fillText(text, x + 3, y + 4);
    c.fillStyle = PALETTE.indiaGate.lettering;
    c.fillText(text, x, y);
  };
  carve(LANDMARK_NAMES[1].split(" ")[0].toUpperCase().split("").join("\u2009"), 1024, 196, "bold 262px Georgia, serif");
  carve("MCMXIV", 215, 200, "bold 78px Georgia, serif");
  carve("MCMXIX", 1833, 200, "bold 78px Georgia, serif");
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// India Gate on its mapped footprint, about 42 m tall. The local x-axis follows
// Kartavya Path, so the great arch opens along x and the monument is wide in z.
export function indiaGate(night: boolean, materials?: MaterialLibrary) {
  const group = new T.Group();
  const { stone, sand, red, cream, shade, lettering, nightEmissive } = PALETTE.indiaGate;
  const pieces: T.BufferGeometry[] = [];
  const tint = new T.Color();

  const add = (source: T.BufferGeometry, colour: string) => {
    const g = source.index ? source.toNonIndexed() : source;
    g.computeVertexNormals();
    const pos = g.getAttribute("position");
    const normal = g.getAttribute("normal");
    const uv = new Float32Array(pos.count * 2);
    const col = new Float32Array(pos.count * 3);
    tint.set(colour);
    for (let i = 0; i < pos.count; i++) {
      const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
      const flat = ny > nx && ny > nz;
      uv[i * 2] = (flat || nx > nz ? pos.getZ(i) : pos.getX(i)) / STONE_TILE_M;
      uv[i * 2 + 1] = (flat ? pos.getX(i) : pos.getY(i)) / STONE_TILE_M;
      // Rain and soot darken the foot of the walls a little
      const k = 0.86 + 0.14 * Math.min(1, pos.getY(i) / 9);
      col.set([tint.r * k, tint.g * k, tint.b * k], i * 3);
    }
    g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    g.setAttribute("color", new T.BufferAttribute(col, 3));
    pieces.push(g);
  };
  const b = (x: number, y: number, z: number, w: number, h: number, d: number, colour: string) =>
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), colour);
  /** A course that sticks out from the wall, with a shadowed underside step. */
  const cornice = (y: number, w: number, d: number, out: number, h: number, colour: string) => {
    b(0, y - h * 0.32, 0, w + out, h * 0.36, d + out, shade);
    b(0, y + h * 0.18, 0, w + out * 2, h * 0.64, d + out * 2, colour);
  };
  /** Side view (z, y) extruded along x and centred. */
  const extrude = (shape: T.Shape, depth: number, colour: string, x = 0) => {
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 28 });
    g.translate(0, 0, -depth / 2).rotateY(Math.PI / 2).translate(x, 0, 0);
    add(g, colour);
  };

  const HALF_W = 13.2; // half width across the road
  const DEEP = 14.4; // thickness along the road
  const SPAN = 4.6; // half of the 9.1 m arch
  const SPRING = 17.4;

  const body = new T.Shape();
  body.moveTo(-HALF_W, 0).lineTo(-HALF_W, 28).lineTo(HALF_W, 28).lineTo(HALF_W, 0).lineTo(SPAN, 0).lineTo(SPAN, SPRING);
  body.absarc(0, SPRING, SPAN, 0, Math.PI, false);
  body.lineTo(-SPAN, 0).closePath();
  extrude(body, DEEP, stone);

  // Stepped archivolt and keystone on both fronts
  for (const side of [-1, 1]) {
    for (const [outer, inner, out, colour] of [[6.5, 5.7, 0.22, sand], [5.7, SPAN, 0.42, cream]] as const) {
      const ring = new T.Shape();
      ring.absarc(0, SPRING, outer, 0, Math.PI, false);
      ring.absarc(0, SPRING, inner, Math.PI, 0, true);
      ring.closePath();
      extrude(ring, out * 2, colour, (side * DEEP) / 2);
    }
    b((side * DEEP) / 2, SPRING + 5.6, 0, 1.3, 2.6, 1.5, cream);
  }

  for (const leg of [-1, 1]) {
    const mid = (leg * (HALF_W + SPAN)) / 2;
    const w = HALF_W - SPAN;
    // Red Bharatpur stone base, then moulded plinth
    b(0, 0.35, mid, DEEP + 3.4, 0.7, w + 3.2, sand);
    b(0, 1.5, mid, DEEP + 2.2, 1.7, w + 2, red);
    b(0, 2.6, mid, DEEP + 1.4, 0.6, w + 1.3, cream);
    b(0, 3.2, mid, DEEP + 0.8, 0.6, w + 0.7, stone);
    // Impost course where the arch springs
    b(0, SPRING - 0.5, mid, DEEP + 1.1, 0.7, w + 0.9, cream);
    b(0, SPRING - 1.05, mid, DEEP + 0.6, 0.4, w + 0.5, shade);
    for (const side of [-1, 1]) {
      const x = (side * DEEP) / 2;
      // Raised borders leave a sunk panel on each leg
      for (const k of [-1, 1]) b(x, 9.9, mid + k * (w / 2 - 0.65), 0.5, 10.1, 1.3, sand);
      b(x, 4.2, mid, 0.5, 1.3, w, sand);
      b(x, 15.6, mid, 0.5, 1.3, w, sand);
      // Roundel in the spandrel
      add(new T.CylinderGeometry(1.15, 1.15, 0.5, 20).rotateZ(Math.PI / 2).translate(x, 24.4, leg * 9.4), sand);
      add(new T.CylinderGeometry(0.8, 0.8, 0.7, 20).rotateZ(Math.PI / 2).translate(x, 24.4, leg * 9.4), cream);
    }
    // Deep doorway on the outer side of each leg
    const zOut = leg * HALF_W;
    b(0, 9, zOut, 7.4, 12, 0.5, sand);
    b(0, 8.3, zOut + leg * 0.05, 4.2, 9.2, 0.5, lettering);
    add(new T.CylinderGeometry(2.1, 2.1, 0.5, 22, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(0, 12.9, zOut + leg * 0.05), lettering);
    b(0, 15.4, zOut, 8.4, 0.7, 1.4, cream);
  }

  // Main entablature
  cornice(22.9 + 3.2, DEEP, HALF_W * 2, 0.35, 0.5, sand);
  for (const side of [-1, 1]) {
    for (let z = -12.3; z <= 12.4; z += 1.23) b(side * (DEEP / 2 + 0.45), 27.55, z, 0.8, 0.6, 0.6, sand);
    for (let x = -6.15; x <= 6.2; x += 1.23) b(x, 27.55, side * (HALF_W + 0.45), 0.6, 0.6, 0.8, sand);
  }
  cornice(28.5, DEEP, HALF_W * 2, 1.15, 1.2, cream);

  // Attic with the inscription, then the stepped top and shallow bowl
  b(0, 31.8, 0, DEEP - 0.6, 5.4, HALF_W * 2 - 0.9, stone);
  for (const side of [-1, 1])
    for (const k of [-1, 1]) b(side * (DEEP / 2 - 0.3), 31.7, k * 11.9, 0.45, 4.4, 1.5, sand);
  cornice(34.7, DEEP - 0.6, HALF_W * 2 - 0.9, 0.7, 0.9, cream);
  b(0, 35.9, 0, 12.2, 1.6, 22.6, stone);
  b(0, 36.85, 0, 12.7, 0.3, 23.1, cream);
  b(0, 37.7, 0, 10, 1.5, 17.6, stone);
  b(0, 38.55, 0, 10.4, 0.3, 18, cream);
  b(0, 39.3, 0, 7.8, 1.3, 12.4, stone);
  b(0, 40.05, 0, 8.2, 0.3, 12.8, cream);
  add(new T.CylinderGeometry(2.7, 3, 0.9, 28).translate(0, 40.6, 0), stone);
  add(new T.CylinderGeometry(3.5, 2.3, 1, 28).translate(0, 41.5, 0), cream);
  add(new T.CylinderGeometry(3.1, 3.1, 0.06, 28).translate(0, 42.02, 0), shade);

  const geometry = mergeGeometries(pieces);
  for (const g of pieces) g.dispose();
  const map = stoneTexture();
  const glow = night ? nightEmissive : 0x000000;
  const mesh = new T.Mesh(
    geometry,
    materials
      ? materials.stone({ map, emissive: glow, emissiveIntensity: night ? 0.14 : 0 })
      : new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9 }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);

  const label = inscriptionTexture();
  for (const side of [-1, 1]) {
    const opts = { map: side < 0 ? label : label.clone(), transparent: true, depthWrite: false };
    const plate = new T.Mesh(
      new T.PlaneGeometry(21, 3.94),
      materials ? materials.ground(opts) : new T.MeshStandardMaterial({ ...opts, roughness: 0.96 }),
    );
    plate.rotation.y = (side * Math.PI) / 2;
    plate.position.set(side * (DEEP / 2 - 0.27), 31.75, 0);
    group.add(plate);
  }
  return group;
}
