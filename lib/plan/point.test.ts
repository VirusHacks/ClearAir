import { describe, expect, it } from "vitest";
import { aqiFromConcentrations, subIndex } from "../aqi";
import { NOW, hourIso, snapshot, station, zone } from "./fixtures";
import { forecastFactor, pointAir, scaleAir } from "./point";

// ~1 km and ~3 km north of a station at (28.60, 77.22).
const S = { lat: 28.6, lon: 77.22 };
const P1 = { lat: 28.609, lon: 77.22 };
const P3 = { lat: 28.627, lon: 77.22 };

describe("pointAir", () => {
  it("High: a station within 2 km read within 90 min", () => {
    const air = pointAir(P1, snapshot({ stations: [station("A", S.lat, S.lon, 150, 60)] }), NOW);
    expect(air.evidence).toBe("high");
    expect(air.aqi).toBe(subIndex("PM2.5", 150));
    expect(air.stations).toHaveLength(1);
    expect(air.stations[0]).toMatchObject({ name: "A", ageMin: 60 });
    expect(air.stations[0].distanceKm).toBeCloseTo(1, 1);
    expect(air.estimate).toBeNull();
  });

  it("Medium: the nearest station is 2–5 km away", () => {
    const air = pointAir(P3, snapshot({ stations: [station("A", S.lat, S.lon, 150, 30)] }), NOW);
    expect(air.evidence).toBe("medium");
    expect(air.aqi).not.toBeNull();
  });

  it("Medium: a close station read 90 min–3 h ago", () => {
    const air = pointAir(P1, snapshot({ stations: [station("A", S.lat, S.lon, 150, 120)] }), NOW);
    expect(air.evidence).toBe("medium");
  });

  it("Low: a close reading older than 3 h is not used; the zone value is kept as an estimate only", () => {
    const air = pointAir(P1, snapshot({ stations: [station("A", S.lat, S.lon, 150, 200)] }), NOW);
    expect(air.evidence).toBe("low");
    expect(air.aqi).toBeNull();
    expect(air.stations).toHaveLength(0);
    expect(air.estimate).not.toBeNull();
  });

  it("Low: only stations farther than 5 km; the estimate says whether it is the model or far stations", () => {
    const far = snapshot({ stations: [station("Far", 28.7, 77.22, 150)], zones: [zone("z-ig", 180, "modelled"), zone("z-an", 300, "measured")] });
    const air = pointAir(P1, far, NOW);
    expect(air.evidence).toBe("low");
    expect(air.aqi).toBeNull();
    expect(air.estimate).toMatchObject({ basis: "model", aqi: zone("z-ig", 180).aqi });
    const nearAnand = pointAir({ lat: 28.646, lon: 77.31 }, far, NOW);
    expect(nearAnand.estimate?.basis).toBe("far-stations");
  });

  it("Unavailable: no snapshot, or a snapshot with nothing in it", () => {
    expect(pointAir(P1, null, NOW)).toMatchObject({ evidence: "unavailable", aqi: null, estimate: null });
    expect(pointAir(P1, snapshot({ stations: [], zones: [] }), NOW).evidence).toBe("unavailable");
  });

  it("blends nearby stations by inverse distance squared (the closer one weighs more)", () => {
    const air = pointAir(P1, snapshot({ stations: [station("Near", S.lat, S.lon, 100), station("Mid", 28.645, 77.22, 300)] }), NOW);
    expect(air.stations.map((s) => s.name)).toEqual(["Near", "Mid"]);
    expect(air.pm25!).toBeGreaterThan(100);
    expect(air.pm25!).toBeLessThan(200);
  });

  it("uses only the PM size a station reports (no invented PM10)", () => {
    const air = pointAir(P1, snapshot({ stations: [station("PM10 only", S.lat, S.lon, undefined, 30, 300)] }), NOW);
    expect(air.pm25).toBeNull();
    expect(air.aqi).toBe(subIndex("PM10", 300));
  });

  it("ignores stations without PM and readings stamped in the future", () => {
    const s = snapshot({ stations: [station("None", S.lat, S.lon, undefined), { ...station("Future", S.lat, S.lon, 100), observedAt: new Date(NOW.getTime() + 60 * 60_000).toISOString() }] });
    expect(pointAir(P1, s, NOW).evidence).toBe("low");
  });
});

describe("forecast at a point", () => {
  it("takes the nearest zone's forecast change relative to its current value", () => {
    const s = snapshot({ zones: [zone("z-lg", 200, "measured", [1, 1, 0.5, 0.4]), zone("z-an", 200, "measured", [1, 1, 2, 2])] });
    expect(forecastFactor({ lat: 28.593, lon: 77.22 }, s, new Date(hourIso(2)))).toBeCloseTo(0.5, 6);
    expect(forecastFactor({ lat: 28.593, lon: 77.22 }, s, new Date(new Date(hourIso(3)).getTime() + 40 * 60_000))).toBeCloseTo(0.4, 6);
  });

  it("is null outside the forecast", () => {
    const s = snapshot({ zones: [zone("z-lg", 200, "measured", [1, 1])] });
    expect(forecastFactor({ lat: 28.593, lon: 77.22 }, s, new Date(hourIso(5)))).toBeNull();
    expect(forecastFactor({ lat: 28.593, lon: 77.22 }, null, NOW)).toBeNull();
  });

  it("scales a station-based value and keeps its evidence", () => {
    const air = pointAir(P1, snapshot({ stations: [station("A", S.lat, S.lon, 150, 30, 250)] }), NOW);
    const later = scaleAir(air, 0.5);
    expect(later.evidence).toBe("high");
    expect(later.aqi).toBe(aqiFromConcentrations(75, 125));
  });
});
