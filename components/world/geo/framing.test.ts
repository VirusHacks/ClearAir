import { describe, expect, it } from "vitest";
import { frameRoute } from "./framing";

const base = { fovDeg: 32, aspect: 390 / 844, polar: 0.62, azimuth: 0, minDistance: 120, maxDistance: 2600 };

describe("frameRoute", () => {
  it("centres the view on the route's bounding box", () => {
    const v = frameRoute([[-100, 0], [100, 40]], base);
    expect(v.target).toEqual([0, 0, 20]);
    expect(v.polar).toBe(0.62);
    expect(v.azimuth).toBe(0);
  });

  it("a longer route is framed from farther away", () => {
    expect(frameRoute([[0, -300], [0, 300]], base).distance).toBeGreaterThan(frameRoute([[0, -100], [0, 100]], base).distance);
  });

  it("an east–west route needs more distance on a portrait phone than on a landscape screen", () => {
    const pts: [number, number][] = [[-300, 0], [300, 0]];
    expect(frameRoute(pts, base).distance).toBeGreaterThan(frameRoute(pts, { ...base, aspect: 16 / 9 }).distance);
  });

  it("keeps every point on screen (projected half-extent within the half-field of view)", () => {
    const pts: [number, number][] = [[-250, -80], [120, 300], [40, -200]];
    const v = frameRoute(pts, { ...base, azimuth: 0.4 });
    const tanV = Math.tan((32 * Math.PI) / 360);
    const right = [Math.cos(0.4), -Math.sin(0.4)];
    for (const [x, z] of pts) {
      const u = (x - v.target[0]) * right[0] + (z - v.target[2]) * right[1];
      expect(Math.abs(u)).toBeLessThanOrEqual(v.distance * tanV * base.aspect);
    }
  });

  it("clamps very short and very long routes", () => {
    expect(frameRoute([[5, 5]], base).distance).toBe(120);
    expect(frameRoute([[-5000, 0], [5000, 0]], base).distance).toBe(2600);
  });
});

describe("frameRoute with panels over the map", () => {
  it("needs more distance when panels cover part of the screen", () => {
    const pts: [number, number][] = [[0, -300], [0, 300]];
    expect(frameRoute(pts, { ...base, insetTop: 0.28, insetBottom: 0.27 }).distance).toBeGreaterThan(frameRoute(pts, base).distance);
  });

  it("shifts the view so the route sits in the free part of the screen", () => {
    const pts: [number, number][] = [[0, -100], [0, 100]];
    // A taller top panel: the free area is lower on screen, so the camera looks a little farther ahead (−z at azimuth 0).
    expect(frameRoute(pts, { ...base, insetTop: 0.35, insetBottom: 0.1 }).target[2]).toBeLessThan(0);
    expect(frameRoute(pts, { ...base, insetTop: 0.1, insetBottom: 0.35 }).target[2]).toBeGreaterThan(0);
    expect(frameRoute(pts, { ...base, insetTop: 0.2, insetBottom: 0.2 }).target[2]).toBeCloseTo(0, 6);
  });
});

it("fits an east-west crossing of the full Delhi pilot on a phone", async () => {
  const { DELHI_VIEW } = await import("./city");
  const v = frameRoute([[-495, 0], [495, 0]], { ...base, maxDistance: DELHI_VIEW.maxDistance });
  expect(v.distance * Math.tan(16 * Math.PI / 180) * base.aspect).toBeGreaterThan(510);
});
