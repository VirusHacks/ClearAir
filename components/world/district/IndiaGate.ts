import * as T from "three";
import { LANDMARK_NAMES } from "@/lib/plan/copy";
import type { Blocks } from "./massing";
import { PALETTE, type MaterialLibrary } from "./look";

// Stylised sandstone arch on the mapped footprint. The local x-axis follows
// Kartavya Path. Recessed archivolts leave the centre open in both directions.
export function indiaGate(blocks: Blocks, night: boolean, materials?: MaterialLibrary) {
  const group = new T.Group();
  const { stone, sand, red, cream, nightEmissive, lettering } = PALETTE.indiaGate;
  const b = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => blocks.box(x, y, z, w, h, d, 0, c);
  const arch = (outer: number, inner: number, top: number, depth: number, tint: string) => {
    const s = new T.Shape();
    s.moveTo(-outer, 0);
    s.lineTo(-outer, top);
    s.lineTo(outer, top);
    s.lineTo(outer, 0);
    s.lineTo(inner, 0);
    s.lineTo(inner, 17);
    s.absarc(0, 17, inner, 0, Math.PI, false);
    s.lineTo(-inner, 0);
    s.closePath();
    const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 22 });
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(Math.PI / 2);
    const mat = materials
      ? materials.lamp({
          color: tint,
          emissive: night ? nightEmissive : 0x000000,
          emissiveIntensity: night ? 0.85 : 0,
        })
      : new T.MeshStandardMaterial({ color: tint, emissive: night ? nightEmissive : 0x000000, roughness: 0.85 });
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  arch(13.7, 5.2, 28, 15, stone);
  arch(12.9, 5.65, 27.2, 16, sand);
  arch(11.9, 6.05, 26.2, 16.6, stone);
  for (const side of [-1, 1]) {
    const z = side * 9.55;
    b(0, 1, z, 19, 2, 9.7, red);
    b(0, 2.4, z, 18.5, 0.8, 9.4, sand);
    b(0, 3.2, z, 18, 0.85, 9, stone);
    b(0, 4, z, 18.4, 0.8, 9.4, cream);
    for (const x of [-8.2, 8.2]) {
      b(x, 11, z, 1, 13.4, 5.6, sand);
      b(x, 17.5, z, 1.7, 0.65, 6.7, cream);
      b(x, 18.1, z, 1.3, 0.6, 6.3, red);
      for (let i = 0; i < 11; i++) b(x, 5.4 + i * 1.02, z, 1.05, 0.056, 5.58, stone);
      for (const k of [-1, 1]) b(x, 11, z + k * 2.25, 1.3, 12.9, 0.45, cream);
    }
  }
  b(0, 27.85, 0, 18.3, 1, 28.5, red);
  b(0, 28.7, 0, 19, 0.7, 29, cream);
  b(0, 31.25, 0, 16.9, 4.5, 26.6, stone);
  for (const sign of [-1, 1]) {
    for (let j = -12; j <= 12; j += 1.5) b(sign * 8.8, 33.2, j, 1, 0.6, 0.69, sand);
    for (const k of [-1, 1]) b(sign * 8.5, 31.1, k * 10.9, 0.55, 2.9, 2.5, sand);
  }
  b(0, 34, 0, 18.8, 0.9, 28.6, cream);
  b(0, 34.8, 0, 17.3, 0.75, 27.1, red);
  b(0, 36, 0, 15, 1.6, 24.7, sand);
  b(0, 37.2, 0, 13, 0.85, 22, stone);
  b(0, 38.4, 0, 11, 1.65, 18.4, sand);
  b(0, 39.7, 0, 11.7, 0.95, 19, cream);
  b(0, 40.7, 0, 8.6, 1.15, 15.1, stone);
  b(0, 41.55, 0, 6.1, 0.6, 10.2, red);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.fillStyle = lettering;
  ctx.font = "bold 88px Georgia";
  ctx.fillText(LANDMARK_NAMES[1].split(" ")[0].toUpperCase().split("").join(" "), 256, 96);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const labelMat = materials
    ? materials.lamp({ map: tex, transparent: true, hazed: true })
    : new T.MeshBasicMaterial({ map: tex, transparent: true });
  const label = new T.Mesh(new T.PlaneGeometry(9, 2.25), labelMat);
  label.rotation.y = -Math.PI / 2;
  label.position.set(-8.48, 31.2, 0);
  group.add(label);
  const back = label.clone();
  back.rotation.y = Math.PI / 2;
  back.position.x = 8.48;
  group.add(back);
  return group;
}
