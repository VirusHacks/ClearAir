import { expect, it } from "vitest";
import { makeBlocks } from "./blocks";

it("replays seed 4242, varies by seed and keeps towers downtown", () => {
  const grid = makeBlocks();
  expect(grid).toEqual(makeBlocks(4242, 80, 12));
  expect(grid.buildings).not.toEqual(makeBlocks(29).buildings);
  expect(grid.buildings.length).toBeGreaterThanOrEqual(300);
  expect(grid.buildings.length).toBeLessThanOrEqual(1500);
  expect(grid.buildings.filter(([, p]) => Math.hypot(p[0], p[1]) < 130).every(([h]) => h > 24)).toBe(true);
  expect(grid.buildings.filter(([, p]) => Math.hypot(p[0], p[1]) > 400).every(([h]) => h < 24)).toBe(true);
  expect(grid.parking.length * grid.green.length).toBeGreaterThan(0);
});
it("keeps every lot inside one block with a sidewalk and no overlapping footprints", () => {
  for (const size of [48, 64, 80, 96, 110]) {
    const city = makeBlocks(4242, size, 12);
    if (size === 48) expect(city.buildings.length).toBeGreaterThan(1000);
    const lots = city.buildings.map(([, p]) => p).concat(city.green, city.parking);
    const blocked = new Set<string>();
    for (const [x, z, x1, , , z1] of lots) {
      for (const line of city.axes)
        if ((x < line + 7 && x1 > line - 7) || (z < line + 7 && z1 > line - 7)) throw new Error("Road overlap");
      for (let i = Math.ceil(x); i < x1; i++)
        for (let j = Math.ceil(z); j < z1; j++) {
          const k = i + ":" + j;
          if (blocked.has(k)) throw new Error("Lot overlap");
          blocked.add(k);
        }
    }
  }
});
