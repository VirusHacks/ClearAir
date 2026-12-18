import { describe, expect, it } from "vitest";
import { MUMBAI_ZONES } from "../../../data/mumbai-zones";
import { DELHI_GEO_BOUNDS } from "../../../lib/cities/delhi-bounds";
import { DELHI } from "../../../lib/live-data/city";
import { GEO_CITIES } from "./index.ts";
import before from "./mumbai-before.json";

/**
 * mumbai-before.json was extracted from scripts/mumbai/ (fetch-sources.ts and
 * build-assets.ts) at the commit before the pipeline became city-agnostic.
 * The Mumbai config must reproduce every one of those constants.
 */
describe("Mumbai geography config reproduces the old pipeline", () => {
  const m = GEO_CITIES.mumbai;

  it("same bounds, origin, folders, raster and tile sizes", () => {
    expect(m.bounds).toEqual(before.bounds);
    expect(m.buildingBounds).toEqual(before.buildingBounds);
    expect(m.origin).toEqual(before.origin);
    expect(m.cacheDir).toBe(before.cache);
    expect(m.outDir).toBe(before.out);
    expect(m.groundRows).toBe(before.groundRows);
    expect(m.buildingTileDeg).toBe(before.tileDeg);
    expect(m.smallGround).toBe(true);
    expect(m.groundSaturation).toBe(1);
    expect(m.terrainBase).toBe("sea-level");
    // Before: TILE = 400, an overview LOD, Uint32 indices, plain .bin files.
    expect([m.tileUnits, m.overviewBuildings, m.compactIndices, m.gzipBinaries]).toEqual([400, true, false, false]);
    expect(m.clipLinesToBounds).toBe(false);
  });

  it("same Overpass queries, character for character", () => {
    expect(m.layers).toEqual(before.layers);
    expect(m.pointLayers).toEqual(["stations", "places"]);
  });

  it("every Mumbai feature on, with the same data", () => {
    const f = m.features;
    expect(f.coast).toBe(true);
    expect(f.transitRoutes?.suburban).toEqual(before.routes);
    expect(f.landmarks?.map((l) => ({ ...l, match: String(l.match) }))).toEqual(before.landmarks);
    expect(f.maritime?.routes).toEqual(before.maritime);
    expect(f.maritime?.anchorages).toEqual(before.anchorages);
    expect(String(f.specialLighting?.necklace)).toBe(before.necklace);
    expect(String(f.specialLighting?.seaLink)).toBe(before.seaLink);
    expect(f.zones?.anchors).toBe(MUMBAI_ZONES);
    expect(f.zones?.reachUnits).toBe(before.reach);
    expect([f.trees, f.rooftopTanks, f.minorStreetMeshes]).toEqual([true, true, true]);
    // New features stay off for Mumbai.
    expect([f.undergroundMetro, f.highlightSchoolsAndOffices]).toEqual([false, false]);
    expect(m.attribution).toEqual(before.attribution);
  });
});

describe("Delhi geography config", () => {
  const d = GEO_CITIES.delhi;

  it("is a small inland pilot box inside the live-data Delhi box", () => {
    expect(d.bounds).toBe(DELHI_GEO_BOUNDS);
    expect(d.bounds.minLat).toBeGreaterThanOrEqual(DELHI.bbox.minLat);
    expect(d.bounds.maxLat).toBeLessThanOrEqual(DELHI.bbox.maxLat);
    expect(d.bounds.minLon).toBeGreaterThanOrEqual(DELHI.bbox.minLon);
    expect(d.bounds.maxLon).toBeLessThanOrEqual(DELHI.bbox.maxLon);
    expect(d.terrainBase).toBe("lowest-point");
    expect(d.outDir).toBe("public/geo/delhi");
    expect(d.cacheDir).toBe(".cache/geo/delhi");
  });

  it("has no coast, ships, Mumbai landmarks, transit animation, special lighting or zones", () => {
    const f = d.features;
    expect(f.coast).toBe(false);
    expect([f.maritime, f.landmarks, f.transitRoutes, f.specialLighting, f.zones]).toEqual([null, null, null, null, null]);
    expect(Object.keys(d.layers)).not.toContain("coastline");
    expect(Object.keys(d.layers)).not.toContain("landmarks");
  });

  it("keeps metro (underground too), schools and offices", () => {
    expect(d.features.undergroundMetro).toBe(true);
    expect(d.features.highlightSchoolsAndOffices).toBe(true);
    expect(d.layers.rail).toContain("subway");
    expect(d.layers.schools).toContain("amenity");
    expect(d.attribution[0]).toMatch(/OpenStreetMap contributors \(ODbL\)/);
  });

  it("queries only its own box", () => {
    const box = `${d.bounds.minLat},${d.bounds.minLon},${d.bounds.maxLat},${d.bounds.maxLon}`;
    for (const [name, q] of Object.entries(d.layers)) {
      const boxes = [...q.matchAll(/\(([\d.,-]+)\)/g)].map((x) => x[1]);
      expect(boxes.length, name).toBeGreaterThan(0);
      for (const b of boxes) expect(b, name).toBe(box);
    }
  });
});
