import { describe, expect, it } from "vitest";
import type { Leg, PointAir } from "./types";
import { openMinutes, sampleLegs, summarize } from "./trip-air";
import { CP, LAJPAT } from "./fixtures";

const air = (aqi: number | null, evidence: PointAir["evidence"] = "high", estimate: PointAir["estimate"] = null): PointAir => ({ evidence, aqi, pm25: null, pm10: null, stations: [], estimate });
const s = (minutes: number, a: PointAir) => ({ at: CP, minutes, open: true, air: a });

describe("summarize", () => {
  it("takes the worst value and the time-weighted average", () => {
    const t = summarize([s(10, air(100)), s(30, air(300))]);
    expect(t.worst).toBe(300);
    expect(t.average).toBe(250);
    expect(t.evidence).toBe("high");
  });

  it("averages plainly when no time passes (a zero-length trip)", () => {
    expect(summarize([s(0, air(200))]).average).toBe(200);
  });

  it("reports the weakest evidence on the route", () => {
    expect(summarize([s(5, air(100, "high")), s(5, air(120, "medium"))]).evidence).toBe("medium");
  });

  it("one Low point: no trip value, only an estimate for 'Why?'", () => {
    const t = summarize([s(5, air(100, "high")), s(5, air(null, "low", { aqi: 320, basis: "model", observedAt: "" }))]);
    expect(t.evidence).toBe("low");
    expect(t.worst).toBeNull();
    expect(t.average).toBeNull();
    expect(t.estimate).toEqual({ aqi: 320, basis: "model" });
  });

  it("one Unavailable point makes the whole trip Unavailable", () => {
    const t = summarize([s(5, air(100, "high")), s(5, air(120, "medium")), s(5, air(null, "unavailable"))]);
    expect(t.evidence).toBe("unavailable");
    expect(t.worst).toBeNull();
  });
});

describe("sampleLegs and openMinutes", () => {
  const legs: Leg[] = [
    { mode: "walk", open: true, path: [LAJPAT, { lat: 28.5707, lon: 77.2365 }], distanceKm: 0.9, minutes: 12 },
    { mode: "metro", open: false, path: [{ lat: 28.5707, lon: 77.2365 }, CP], distanceKm: 8, minutes: 20 },
  ];

  it("splits each leg's minutes over its samples", () => {
    const samples = sampleLegs(legs);
    const walk = samples.filter((x) => x.open);
    const ride = samples.filter((x) => !x.open);
    expect(walk.reduce((a, x) => a + x.minutes, 0)).toBeCloseTo(12, 6);
    expect(ride.reduce((a, x) => a + x.minutes, 0)).toBeCloseTo(20, 6);
    expect(ride.length).toBeGreaterThan(10);
  });

  it("counts only open legs as open minutes", () => {
    expect(openMinutes(legs)).toBe(12);
  });

  it("a zero-length leg still gives one sample", () => {
    expect(sampleLegs([{ mode: "auto", open: true, path: [CP, CP], distanceKm: 0, minutes: 0 }])).toHaveLength(1);
  });
});
