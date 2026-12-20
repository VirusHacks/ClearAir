import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { DISTRICTS } from "../cold/districts";
import { districtFile, localPoint, streetFocus, seedRandom, type StreetPack } from "./streets";

it("streams a real, compact, distinct local road network for every Delhi district", () => {
  for (const d of DISTRICTS) {
    const bytes = readFileSync("public" + districtFile(d.id));
    expect(bytes.length).toBeLessThan(5_000_000);
    const pack = JSON.parse(gunzipSync(bytes).toString()) as StreetPack;
    expect(pack.id).toBe(d.id);
    expect(pack.roads.length).toBeGreaterThan(100);
    expect(pack.buildings.length).toBeGreaterThan(10);
    expect(localPoint(d.centroid, pack)).toEqual([0, 0]);
    const f = streetFocus(pack);
    expect(f.name).toBeTruthy();
    expect(f.length).toBeGreaterThan(30);
    expect(Math.hypot(f.x, f.z)).toBeLessThan(25000);
  }
  expect(() => districtFile("unknown")).toThrow();
});
it("replays the same seed without changing other blocks", () => {
  const rolls = (seed: number) => Array.from({ length: 8 }, seedRandom(seed));
  expect(rolls(4242)).toEqual(rolls(4242));
  expect(rolls(4242)).not.toEqual(rolls(43));
});

it("reserves the whole rotated lot and rejects infill on mapped streets, parks and earlier lots", async () => {
  const { LotGrid } = await import("./lots");
  const grid = new LotGrid(100);
  grid.blockLine([-60, 0, 60, 0], 12);
  grid.blockPolygon([25, 25, 55, 25, 55, 55, 25, 55]);
  expect(grid.claim(0, 8, 20, 10, Math.PI / 4)).toBe(false);
  expect(grid.claim(36, 34, 10, 10, 0)).toBe(false);
  expect(grid.claim(0, 32, 16, 12, 0.3)).toBe(true);
  expect(grid.claim(10, 30, 12, 16, 0.3)).toBe(false);
  expect(grid.claim(-32, -42, 14, 9, 0.8)).toBe(true);
});
it("frames the mapped monument only in New Delhi, retaining a real road for the other districts", async () => {
  const { gateFocus } = await import("./streets");
  const read = (id: string) => JSON.parse(gunzipSync(readFileSync("public" + districtFile(id))).toString()) as StreetPack;
  expect(gateFocus(read("new-delhi"))?.name).toBe("India Gate");
  expect(gateFocus(read("east-delhi"))).toBeNull();
});

it("keeps Shahi Road open where a mapped footprint crosses its traffic lanes", async () => {
  const { LotGrid, rectangle } = await import("./lots");
  const pack = JSON.parse(gunzipSync(readFileSync("public" + districtFile("south-west-delhi"))).toString()) as StreetPack;
  const f = streetFocus(pack, undefined, "shahi road");
  const local = (line: number[]) => line.map((v, i) => v - (i % 2 ? f.z : f.x));
  const lanes = new LotGrid(80);
  for (const [, name, line] of pack.roads) if (name === f.name) lanes.blockLine(local(line), 5);
  const crossing = pack.buildings.map(([, p]) => local(p)).find(p => p.some((x, i) => i % 2 === 0 && Math.hypot(x, p[i + 1]) < 2));
  expect(crossing).toBeDefined();
  expect(lanes.overlaps(crossing!)).toBe(true);
  const frontage = rectangle(-10 * Math.sin(f.angle), 10 * Math.cos(f.angle), 12, 8, f.angle);
  expect(lanes.overlaps(frontage)).toBe(false);
  expect(lanes.claim(-10 * Math.sin(f.angle), 10 * Math.cos(f.angle), 12, 8, f.angle)).toBe(true);
});

it("keeps the camera at the same location when changing district origins", async () => {
  const { streetLocation } = await import("./streets");
  const packs = ["new-delhi", "south-west-delhi"].map(id =>
    JSON.parse(gunzipSync(readFileSync("public" + districtFile(id))).toString()) as StreetPack);
  const location = streetLocation([332.5, -808.3], packs[0]);
  const inNext = localPoint(location, packs[1]);
  const returned = localPoint(streetLocation(inNext, packs[1]), packs[0]);
  expect(returned[0]).toBeCloseTo(332.5);
  expect(returned[1]).toBeCloseTo(-808.3);
});
