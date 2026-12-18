import { describe, expect, it } from "vitest";
import { clipWaysToBounds } from "./clip.ts";
import type { OsmElement } from "./osm.ts";

const B = { minLat: 0, maxLat: 1, minLon: 0, maxLon: 1 };
const way = (pts: [number, number][]): OsmElement => ({ type: "way", id: 7, tags: { highway: "primary" }, geometry: pts.map(([lat, lon]) => ({ lat, lon })) });
const coords = (e: OsmElement) => (e.type === "way" ? (e.geometry ?? []).map((p) => [p!.lat, p!.lon]) : []);

describe("clipWaysToBounds", () => {
  it("keeps a way fully inside unchanged", () => {
    const w = way([[0.2, 0.2], [0.5, 0.5]]);
    expect(clipWaysToBounds([w], B)).toEqual([w]);
  });

  it("cuts a way that leaves the box at the edge", () => {
    const out = clipWaysToBounds([way([[0.5, 0.5], [0.5, 1.5]])], B);
    expect(out.map(coords)).toEqual([[[0.5, 0.5], [0.5, 1]]]);
  });

  it("splits a way that leaves and comes back into two pieces, with the same tags", () => {
    const out = clipWaysToBounds([way([[0.5, 0.2], [0.5, 1.5], [0.8, 1.5], [0.8, 0.2]])], B);
    expect(out.map(coords)).toEqual([
      [[0.5, 0.2], [0.5, 1]],
      [[0.8, 1], [0.8, 0.2]],
    ]);
    expect(out.every((e) => e.tags?.highway === "primary")).toBe(true);
  });

  it("keeps a segment that crosses the whole box", () => {
    const out = clipWaysToBounds([way([[0.5, -1], [0.5, 2]])], B);
    expect(out.map(coords)).toEqual([[[0.5, 0], [0.5, 1]]]);
  });

  it("drops ways entirely outside, and leaves nodes and relations alone", () => {
    const node: OsmElement = { type: "node", id: 1, lat: 5, lon: 5 };
    expect(clipWaysToBounds([way([[2, 2], [3, 3]]), node], B)).toEqual([node]);
  });
});
