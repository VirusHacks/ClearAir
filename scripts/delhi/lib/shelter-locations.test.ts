import { expect, it } from "vitest";
import { toLocationFile } from "./shelter-locations.ts";

it("drops a point shared by more than 3 shelters, keeps the rest, and lists the misses", () => {
  const office = { lat: 28.639, lon: 77.234 };
  const file = toLocationFile(
    { 1: { lat: 28.642, lon: 77.239 }, 2: office, 3: office, 4: office, 5: office, 6: null, 7: { lat: 28.7, lon: 77.1 } },
    new Date("2026-12-19T00:00:00Z"),
  );
  expect(file.locations[1]).toEqual({ lat: 28.642, lon: 77.239 });
  expect(file.locations[2]).toBeNull();
  expect(file.unmatched).toEqual([2, 3, 4, 5, 6]);
  expect(file).toMatchObject({ source: "DUSIB night shelter pages (map location)", downloadedAt: "2026-12-19" });
});
