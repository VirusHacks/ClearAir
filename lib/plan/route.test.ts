import { describe, expect, it } from "vitest";
import { distanceKm } from "../geo";
import { BUS_TIME_FACTOR, METRO_WAIT_MIN, SPEED_KMH, STRAIGHT_LINE_DETOUR } from "./config";
import { CP, LAJPAT, METRO } from "./fixtures";
import { buildLegs, nearestMetro } from "./route";

const straight = distanceKm(LAJPAT, CP);
const road = { provider: "amazon-location" as const, path: [LAJPAT, { lat: 28.6, lon: 77.23 }, CP], distanceKm: 9.8, minutes: 31 };

describe("buildLegs", () => {
  it("auto without a road route: one open straight-line leg, timed at the mode's speed", () => {
    const { legs, route } = buildLegs({ from: LAJPAT, to: CP, mode: "auto", metro: METRO });
    expect(route).toBe("straight-line");
    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({ mode: "auto", open: true, path: [LAJPAT, CP] });
    expect(legs[0].distanceKm).toBeCloseTo(straight * STRAIGHT_LINE_DETOUR, 3);
    expect(legs[0].minutes).toBeCloseTo((straight * STRAIGHT_LINE_DETOUR * 60) / SPEED_KMH.auto, 3);
  });

  it("car with a road route: uses its geometry, distance and time; enclosed", () => {
    const { legs, route } = buildLegs({ from: LAJPAT, to: CP, mode: "car", metro: METRO, road });
    expect(route).toBe("amazon-location");
    expect(legs).toEqual([{ mode: "car", open: false, path: road.path, distanceKm: 9.8, minutes: 31 }]);
  });

  it("bus on a road route is slower than a car, and enclosed", () => {
    const { legs } = buildLegs({ from: LAJPAT, to: CP, mode: "bus", metro: METRO, road });
    expect(legs[0].open).toBe(false);
    expect(legs[0].minutes).toBeCloseTo(31 * BUS_TIME_FACTOR, 6);
  });

  it.each(["walk", "auto", "twowheeler"] as const)("%s is open", (mode) => {
    expect(buildLegs({ from: LAJPAT, to: CP, mode, metro: METRO }).legs.every((l) => l.open)).toBe(true);
  });

  it("metro: an open walk to the nearest station, an enclosed ride, an open walk from the station", () => {
    const { legs } = buildLegs({ from: LAJPAT, to: CP, mode: "metro", metro: METRO, road });
    expect(legs.map((l) => [l.mode, l.open])).toEqual([
      ["walk", true],
      ["metro", false],
      ["walk", true],
    ]);
    expect(legs[0].toStation).toBe("Lajpat Nagar");
    expect(legs[1]).toMatchObject({ fromStation: "Lajpat Nagar", toStation: "Rajiv Chowk" });
    expect(legs[2].fromStation).toBe("Rajiv Chowk");
    const ride = distanceKm(METRO[0], METRO[1]) * STRAIGHT_LINE_DETOUR;
    expect(legs[1].minutes).toBeCloseTo((ride * 60) / SPEED_KMH.metro + METRO_WAIT_MIN, 3);
    // Walks are straight-line estimates; the road route is not used for metro.
    expect(legs[0].path).toEqual([LAJPAT, { lat: METRO[0].lat, lon: METRO[0].lon }]);
  });

  it("metro where both ends share the nearest station (or there are no stations): a walk", () => {
    const near = { lat: 28.633, lon: 77.22 };
    expect(buildLegs({ from: CP, to: near, mode: "metro", metro: METRO }).legs.map((l) => l.mode)).toEqual(["walk"]);
    expect(buildLegs({ from: LAJPAT, to: CP, mode: "metro", metro: [] }).legs.map((l) => l.mode)).toEqual(["walk"]);
  });

  it("a zero-length trip has one leg of no length and no time", () => {
    const { legs } = buildLegs({ from: CP, to: CP, mode: "auto", metro: METRO });
    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({ distanceKm: 0, minutes: 0 });
  });
});

describe("nearestMetro", () => {
  it("finds the closest station and its distance", () => {
    const n = nearestMetro(LAJPAT, METRO)!;
    expect(n.station.name).toBe("Lajpat Nagar");
    expect(n.km).toBeCloseTo(distanceKm(LAJPAT, METRO[0]), 6);
    expect(nearestMetro(LAJPAT, [])).toBeNull();
  });
});
