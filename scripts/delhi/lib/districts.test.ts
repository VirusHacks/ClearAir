import { describe, expect, it } from "vitest";
import { assembleRings, simplify, toDistrictFile } from "./districts.ts";

const way = (pts: [number, number][]) => ({ type: "way", role: "outer", geometry: pts.map(([lat, lon]) => ({ lat, lon })) });

describe("district boundaries", () => {
  it("joins outer ways into a closed ring, reversing pieces where needed", () => {
    const rings = assembleRings([way([[0, 0], [0, 1]]), way([[1, 1], [0, 1]]), way([[1, 1], [0, 0]])]);
    expect(rings).toHaveLength(1);
    expect(rings[0][0]).toEqual(rings[0].at(-1));
    expect(rings[0]).toHaveLength(4);
  });

  it("simplifies a ring to at most 200 points while keeping its corners", () => {
    const dense: [number, number][] = [];
    for (let i = 0; i <= 1000; i++) dense.push([77 + i / 1000, 28]);
    for (let i = 0; i <= 1000; i++) dense.push([78, 28 + i / 1000]);
    dense.push([77, 28]);
    const out = simplify(dense, 0.0005);
    expect(out.length).toBeLessThanOrEqual(200);
    expect(out).toContainEqual([78, 28]);
  });

  it("writes names, centroids, source, date and the ODbL credit", () => {
    const file = toDistrictFile(
      [{ type: "relation", id: 1, tags: { "name:en": "New Delhi" }, members: [way([[28.6, 77.2], [28.6, 77.3], [28.7, 77.3], [28.7, 77.2], [28.6, 77.2]])] }],
      new Date("2026-12-19T00:00:00Z"),
    );
    expect(file).toMatchObject({ source: "OpenStreetMap (Overpass API)", attribution: "© OpenStreetMap contributors (ODbL)", downloadedAt: "2026-12-19" });
    expect(file.districts[0]).toMatchObject({ id: "new-delhi", name: "New Delhi" });
    expect(file.districts[0].centroid.lat).toBeCloseTo(28.65, 2);
    expect(file.districts[0].centroid.lon).toBeCloseTo(77.25, 2);
  });
});
