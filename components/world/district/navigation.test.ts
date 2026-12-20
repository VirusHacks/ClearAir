import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { groundPoint, zoomPose, tapTracker, viewFog } from "./navigation";

it("projects a pointer onto the city and zooms around that same point", () => {
  const cam = new PerspectiveCamera(49, 1.5, 0.2, 1150);
  cam.position.set(75, 108, 98);
  const target = new Vector3(12, 0, 7);
  cam.lookAt(target);
  cam.updateMatrixWorld();
  const anchor = groundPoint(cam, 0.33, -0.22)!;
  expect(anchor.y).toBeCloseTo(0);
  const next = zoomPose(cam.position, target, anchor, 0.5, 6, 350);
  cam.position.copy(next.position);
  cam.lookAt(next.target);
  cam.updateMatrixWorld();
  expect(anchor.clone().project(cam).x).toBeCloseTo(0.33);
  expect(anchor.clone().project(cam).y).toBeCloseTo(-0.22);
  expect(next.target.y).toBeCloseTo(0);
  expect(zoomPose(next.position, next.target, anchor, 20, 6, 350).position.distanceTo(
    zoomPose(next.position, next.target, anchor, 20, 6, 350).target)).toBeCloseTo(350);
});

it("ignores sky and rejects a drag returning to its starting point, a pinch, and a cancellation", () => {
  const cam = new PerspectiveCamera(49, 1, 0.2, 1150);
  cam.position.set(0, 4, 0);
  cam.updateMatrixWorld();
  expect(groundPoint(cam, 0, 0.6)).toBeNull();
  const tap = tapTracker();
  tap.down(1, 10, 20);
  tap.move(1, 80, 20);
  expect(tap.up(1, 10, 20)).toBe(false);
  tap.down(1, 10, 20);
  tap.down(2, 30, 20);
  expect(tap.up(2, 30, 20)).toBe(false);
  expect(tap.up(1, 10, 20)).toBe(false);
  tap.down(1, 10, 20);
  tap.cancel();
  expect(tap.up(1, 10, 20)).toBe(false);
  tap.down(3, 10, 20);
  expect(tap.up(3, 13, 21)).toBe(true);
});

it("keeps the centre visible at full zoom out while preserving street-level weather", () => {
  expect(viewFog(30, 320, false)).toEqual({ near: 166.4, far: 320 });
  for (const far of [288, 320, 510]) {
    const wide = viewFog(360, far, false);
    expect(wide.far).toBeGreaterThan(440);
    expect(wide.near).toBeGreaterThan(300);
    expect(wide.near).toBeLessThan(wide.far);
  }
});
