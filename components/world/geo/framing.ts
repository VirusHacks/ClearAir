/**
 * Camera framing for a trip: the view that fits From, To and the route on
 * screen, for the screen's shape and the camera's tilt. Pure, so it is tested
 * without a renderer; Controls.tsx applies it with setLookAt.
 */
import type { CameraView } from "@/store/geo-scene";

export interface FrameOptions {
  fovDeg: number;
  /** Screen width / height. */
  aspect: number;
  polar: number;
  azimuth: number;
  minDistance: number;
  maxDistance: number;
  /** Room around the route, as a factor (1.3 = 30 % extra). */
  margin?: number;
  /** Fractions of the screen height covered by panels at the top and bottom. */
  insetTop?: number;
  insetBottom?: number;
}

/** Points are world [x, z]. */
export function frameRoute(points: readonly (readonly [number, number])[], o: FrameOptions): CameraView & { polar: number; azimuth: number } {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  // Screen-right and look-ahead directions on the ground, for a camera at this azimuth.
  const right = [Math.cos(o.azimuth), -Math.sin(o.azimuth)];
  const ahead = [-Math.sin(o.azimuth), -Math.cos(o.azimuth)];
  let halfW = 0;
  let halfD = 0;
  for (const [x, z] of points) {
    halfW = Math.max(halfW, Math.abs((x - cx) * right[0] + (z - cz) * right[1]));
    halfD = Math.max(halfD, Math.abs((x - cx) * ahead[0] + (z - cz) * ahead[1]));
  }
  const tanV = Math.tan((o.fovDeg * Math.PI) / 360);
  const margin = o.margin ?? 1.3;
  const top = o.insetTop ?? 0;
  const bottom = o.insetBottom ?? 0;
  const free = Math.max(0.2, 1 - top - bottom);
  // Ground depth is foreshortened by the tilt; width is limited by the horizontal field of view;
  // only the free part of the screen height counts.
  const need = Math.max(halfW / (tanV * o.aspect), (halfD * Math.cos(o.polar)) / (tanV * free)) * margin;
  const distance = Math.min(o.maxDistance, Math.max(o.minDistance, need));
  // The free area's centre is (top − bottom) / 2 of the screen below its middle: look that much farther ahead.
  const shift = ((top - bottom) / 2) * ((2 * distance * tanV) / Math.max(0.2, Math.cos(o.polar)));
  return { target: [cx + ahead[0] * shift, 0, cz + ahead[1] * shift], distance, polar: o.polar, azimuth: o.azimuth };
}
