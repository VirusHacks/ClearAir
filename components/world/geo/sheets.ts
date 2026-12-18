/** Sheets that follow the ground: the fog veil and the smog haze are stacks of these. */
import * as THREE from "three";
import { METRES_PER_UNIT, TERRAIN_EXAGGERATION } from "@/lib/cities/projection";
import type { GeoAssets } from "./assets";

/** The terrain surface raised by `lift`, so the veil follows the ground. */
export function terrainSheet(a: GeoAssets, lift: number) {
  const t = a.terrain;
  const pos = new Float32Array(t.cols * t.rows * 3);
  for (let r = 0; r < t.rows; r++) {
    for (let c = 0; c < t.cols; c++) {
      const i = r * t.cols + c;
      pos[i * 3] = Math.min(a.meta.world.maxX, t.x0 + c * t.cell);
      pos[i * 3 + 1] = Math.max(0.1, (t.heights[i] / 10 / METRES_PER_UNIT) * TERRAIN_EXAGGERATION) + lift;
      pos[i * 3 + 2] = Math.min(a.meta.world.maxZ, t.z0 + r * t.cell);
    }
  }
  const idx = new Uint32Array((t.cols - 1) * (t.rows - 1) * 6);
  let k = 0;
  for (let r = 0; r < t.rows - 1; r++) {
    for (let c = 0; c < t.cols - 1; c++) {
      const i = r * t.cols + c;
      idx.set([i, i + t.cols, i + 1, i + 1, i + t.cols, i + t.cols + 1], k);
      k += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
