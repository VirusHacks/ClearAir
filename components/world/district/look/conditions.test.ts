import { describe, expect, it } from "vitest";
import { airFromReadings, fogFromVisibility, smogFromPm25 } from "./conditions";

describe("smogFromPm25", () => {
  it("returns null when reading is missing or non-finite", () => {
    expect(smogFromPm25(null)).toBeNull();
    expect(smogFromPm25(Number.NaN)).toBeNull();
    expect(smogFromPm25(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("clamps endpoints at <=30 and >=250 and matches starting power curve", () => {
    expect(smogFromPm25(0)).toBe(0);
    expect(smogFromPm25(30)).toBe(0);
    expect(smogFromPm25(250)).toBe(1);
    expect(smogFromPm25(600)).toBe(1);
    expect(smogFromPm25(140)).toBeCloseTo(Math.pow(0.5, 0.8), 6);
  });

  it("never decreases as PM2.5 rises", () => {
    let prev = smogFromPm25(0)!;
    for (let pm = 5; pm <= 400; pm += 5) {
      const cur = smogFromPm25(pm)!;
      expect(cur).toBeGreaterThanOrEqual(prev);
      prev = cur;
    }
  });
});

describe("fogFromVisibility", () => {
  it("returns null when forecast visibility is missing", () => {
    expect(fogFromVisibility(null)).toBeNull();
    expect(fogFromVisibility(Number.NaN)).toBeNull();
  });

  it("is 0 at >=5000m, 1 at <=100m, and rises logarithmically as visibility falls", () => {
    expect(fogFromVisibility(10000)).toBe(0);
    expect(fogFromVisibility(5000)).toBe(0);
    expect(fogFromVisibility(100)).toBe(1);
    expect(fogFromVisibility(40)).toBe(1);
    const v2000 = fogFromVisibility(2000)!;
    const v1000 = fogFromVisibility(1000)!;
    const v400 = fogFromVisibility(400)!;
    expect(v2000).toBeGreaterThan(0);
    expect(v1000).toBeGreaterThan(v2000);
    expect(v400).toBeGreaterThan(v1000);
    expect(v400).toBeLessThan(1);
    // Geometric midpoint sqrt(5000 * 100) ~= 707.1m should map to 0.5
    expect(fogFromVisibility(Math.sqrt(5000 * 100))).toBeCloseTo(0.5, 5);
  });
});

describe("airFromReadings", () => {
  it("keeps smog and fog independent including null readings", () => {
    expect(airFromReadings(null, null)).toEqual({ smog: null, fog: null });
    expect(airFromReadings(245, null)).toEqual({ smog: smogFromPm25(245), fog: null });
    expect(airFromReadings(null, 200)).toEqual({ smog: null, fog: fogFromVisibility(200) });
  });
});
