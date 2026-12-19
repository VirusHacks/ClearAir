import { expect, it } from "vitest";
import { DISTRICTS, districtAt } from "./districts";

it("finds the district that contains a point", () => {
  expect(DISTRICTS).toHaveLength(13);
  expect(districtAt({ lat: 28.613, lon: 77.229 }).name).toMatch(/New Delhi/);
  expect(districtAt({ lat: 28.592, lon: 77.046 }).name).toMatch(/South West/);
  expect(districtAt({ lat: 28.656, lon: 77.23 }).name).toMatch(/Old Delhi|Central/);
});

it("falls back to the nearest district centre for a point in no polygon", () => {
  // Inside Delhi's bounding box but over Haryana, outside every Delhi district.
  const d = districtAt({ lat: 28.45, lon: 76.86 });
  expect(d.id).toBe("south-west-delhi");
});
