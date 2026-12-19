import { expect, it } from "vitest";
import { districtReport, publicPins } from "./city-places";
import type { Shelter } from "./shelters";
const shelter = {
  nsid: 42,
  name: "Example",
  code: "x",
  section: "building",
  location: { lat: 28.6, lon: 77.22 },
  district: "new-delhi",
  capacity: 40,
  for: "women",
  lastNight: { used: 11, date: "2026-12-17" },
} satisfies Shelter;
it("keeps a single dated denominator, skipping older, missing and summer reports", () => {
  const rows = [
    shelter,
    { ...shelter, lastNight: null },
    { ...shelter, lastNight: { used: 22, date: "2026-12-16" } },
    { ...shelter, section: "summer" as const },
  ];
  expect(districtReport(rows, "new-delhi", new Date("2026-12-19"))).toEqual({
    count: 3,
    used: 11,
    capacity: 40,
    date: "2026-12-17",
  });
  expect(districtReport(rows.slice(1, 2), "new-delhi", new Date("2026-12-19")).date).toBeNull();
});
it("keeps unlocated and off-season shelters off the map and labels public places separately", () => {
  const pins = publicPins([shelter, { ...shelter, location: null }, { ...shelter, section: "summer" }], new Date("2026-12-19"));
  expect(pins.filter((p) => p.shelter)).toHaveLength(1);
  expect(pins.some((p) => !p.shelter)).toBe(true);
});
