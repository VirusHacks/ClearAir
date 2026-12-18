import { describe, expect, it } from "vitest";
import { DELHI_GEO_BOUNDS, DELHI_ORIGIN, DELHI_WORLD, delhiToGeo, delhiToWorld } from "./delhi-bounds";
import { METRES_PER_UNIT as M_UNIT, MUMBAI_GEO_BOUNDS, MUMBAI_ORIGIN, MUMBAI_WORLD, TERRAIN_EXAGGERATION, mumbaiToGeo, mumbaiToWorld } from "./mumbai-bounds";
import { createProjection } from "./projection";

/** Mumbai's projection exactly as it was written before the pipeline became city-agnostic. */
const OLD = (() => {
  const origin = { lat: 19.07, lon: 72.88 };
  const mLat = 110_574;
  const mLon = 111_320 * Math.cos((origin.lat * Math.PI) / 180);
  const toWorld = (lat: number, lon: number): [number, number] => [((lon - origin.lon) * mLon) / 10, (-(lat - origin.lat) * mLat) / 10];
  const toGeo = (x: number, z: number) => ({ lat: origin.lat - (z * 10) / mLat, lon: origin.lon + (x * 10) / mLon });
  const [minX, minZ] = toWorld(19.29, 72.76);
  const [maxX, maxZ] = toWorld(18.88, 73.05);
  return { toWorld, toGeo, world: { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ } };
})();

describe("Mumbai projection is unchanged", () => {
  it("keeps today's constants", () => {
    expect(MUMBAI_GEO_BOUNDS).toEqual({ minLat: 18.88, maxLat: 19.29, minLon: 72.76, maxLon: 73.05 });
    expect(MUMBAI_ORIGIN).toEqual({ lat: 19.07, lon: 72.88 });
    expect(M_UNIT).toBe(10);
    expect(TERRAIN_EXAGGERATION).toBe(1.5);
  });

  it("gives bit-identical world coordinates, inverse and extent", () => {
    for (let lat = 18.88; lat <= 19.29; lat += 0.0137) {
      for (let lon = 72.76; lon <= 73.05; lon += 0.0113) {
        expect(mumbaiToWorld(lat, lon)).toEqual(OLD.toWorld(lat, lon));
        const [x, z] = OLD.toWorld(lat, lon);
        expect(mumbaiToGeo(x, z)).toEqual(OLD.toGeo(x, z));
      }
    }
    expect(MUMBAI_WORLD).toEqual(OLD.world);
  });
});

describe("Delhi projection", () => {
  it("covers the pilot box, about 10 × 10 km", () => {
    expect(DELHI_WORLD.width * 10).toBeGreaterThan(9_500);
    expect(DELHI_WORLD.width * 10).toBeLessThan(10_500);
    expect(DELHI_WORLD.depth * 10).toBeGreaterThan(9_500);
    expect(DELHI_WORLD.depth * 10).toBeLessThan(10_500);
  });

  it("centres the origin and round-trips to well under a metre", () => {
    expect(delhiToWorld(DELHI_ORIGIN.lat, DELHI_ORIGIN.lon)).toEqual([0, -0]);
    const p = delhiToWorld(28.632, 77.219);
    const g = delhiToGeo(p[0], p[1]);
    expect(Math.abs(g.lat - 28.632) * 110_574).toBeLessThan(0.01);
    expect(Math.abs(g.lon - 77.219) * 97_700).toBeLessThan(0.01);
  });

  it("puts +x east and −z north", () => {
    const [x1, z1] = delhiToWorld(DELHI_GEO_BOUNDS.maxLat, DELHI_GEO_BOUNDS.maxLon);
    expect(x1).toBeGreaterThan(0);
    expect(z1).toBeLessThan(0);
  });

  it("is the same function as any other city's, with its own origin", () => {
    const p = createProjection(DELHI_ORIGIN, DELHI_GEO_BOUNDS);
    expect(p.toWorld(28.6, 77.2)).toEqual(delhiToWorld(28.6, 77.2));
    expect(p.world).toEqual(DELHI_WORLD);
  });
});
