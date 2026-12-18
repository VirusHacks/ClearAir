import { describe, expect, it } from "vitest";
import { AQI_BANDS, AQI_GRADIENT_STOPS, concentrationForIndex, getAqiBand } from "../aqi";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M } from "../plan/config";
import {
  AQI_COLORS,
  AQI_GRADIENT,
  CLEAN_DAY_AQI,
  CLEAN_DAY_PM25,
  FOG_COLOR,
  MAX_PARTICLES,
  MAX_SMOG_OPACITY,
  smogOpacity,
  SMOG_COLOR,
  aqiColor,
  fogOpacity,
  fogStep,
  hazeDensity,
  particleCount,
} from "./tokens";

describe("AQI colours", () => {
  it("are Aura's CPCB colours, unchanged, and lib/aqi.ts takes them from here", () => {
    expect(AQI_COLORS).toEqual({
      Good: { color: "#2f9e44", ink: "#ffffff" },
      Satisfactory: { color: "#94c947", ink: "#1f2a10" },
      Moderate: { color: "#f5c518", ink: "#3a2c00" },
      Poor: { color: "#f08c00", ink: "#ffffff" },
      "Very Poor": { color: "#e03131", ink: "#ffffff" },
      Severe: { color: "#7d1d2f", ink: "#ffffff" },
    });
    for (const b of AQI_BANDS) expect(b.color).toBe(AQI_COLORS[b.category].color);
    for (const b of AQI_BANDS) expect(b.ink).toBe(AQI_COLORS[b.category].ink);
    expect(AQI_GRADIENT_STOPS).toBe(AQI_GRADIENT);
  });

  it("the same AQI always gets the same colour", () => {
    for (let aqi = 0; aqi <= 500; aqi++) {
      expect(aqiColor(aqi)).toBe(getAqiBand(aqi).color);
      expect(aqiColor(aqi)).toBe(aqiColor(aqi));
    }
  });

  it("smog and fog have their own colours, outside the AQI palette", () => {
    const palette = Object.values(AQI_COLORS).map((c) => c.color);
    expect(palette).not.toContain(SMOG_COLOR);
    expect(palette).not.toContain(FOG_COLOR);
    expect(FOG_COLOR).toBe("#9fb3c8");
    expect(SMOG_COLOR).not.toBe(FOG_COLOR);
  });
});

describe("haze and particles from PM2.5", () => {
  const range = Array.from({ length: 601 }, (_, i) => i);

  it("are deterministic and never decrease as PM2.5 rises", () => {
    for (let i = 1; i < range.length; i++) {
      expect(hazeDensity(range[i])).toBeGreaterThanOrEqual(hazeDensity(range[i - 1]));
      expect(particleCount(range[i])).toBeGreaterThanOrEqual(particleCount(range[i - 1]));
      expect(hazeDensity(range[i])).toBe(hazeDensity(range[i]));
    }
  });

  it("are clamped: none for clean air, a fixed maximum for severe", () => {
    expect(hazeDensity(0)).toBe(0);
    expect(particleCount(0)).toBe(0);
    expect(hazeDensity(-5)).toBe(0);
    expect(hazeDensity(5000)).toBe(1);
    expect(particleCount(5000)).toBe(MAX_PARTICLES);
    expect(Number.isInteger(particleCount(123.4))).toBe(true);
  });

  it("clearly separate a clean day, Moderate and Very Poor", () => {
    const at = (aqi: number) => concentrationForIndex("PM2.5", aqi);
    expect(hazeDensity(at(50))).toBeLessThan(0.15);
    expect(hazeDensity(at(200))).toBeGreaterThan(hazeDensity(at(50)) + 0.15);
    expect(hazeDensity(at(400))).toBeGreaterThan(hazeDensity(at(200)) + 0.25);
    expect(particleCount(at(400))).toBeGreaterThan(2 * particleCount(at(200)));
  });

  it("a clean day is AQI 50", () => {
    expect(CLEAN_DAY_AQI).toBe(50);
    expect(CLEAN_DAY_PM25).toBe(concentrationForIndex("PM2.5", 50));
  });

  it("the haze sheet's opacity follows the haze density and stays readable", () => {
    for (let pm = 0; pm < 600; pm += 5) expect(smogOpacity(pm + 5)).toBeGreaterThanOrEqual(smogOpacity(pm));
    expect(smogOpacity(5000)).toBe(MAX_SMOG_OPACITY);
    expect(MAX_SMOG_OPACITY).toBeLessThan(0.7);
    expect(smogOpacity(null)).toBe(0);
  });

  it("unknown PM2.5 draws no haze (the caller shows 'No reliable reading' instead)", () => {
    expect(hazeDensity(null)).toBe(0);
    expect(particleCount(null)).toBe(0);
  });
});

describe("fog from visibility", () => {
  it("is transparent when clear and opaque-ish only in very dense fog, in five steps", () => {
    expect(fogOpacity(10_000)).toBe(0);
    expect(fogOpacity(800)).toBeGreaterThan(0);
    expect(new Set([10_000, 800, 300, 100, 20].map(fogOpacity)).size).toBe(5);
    expect(fogOpacity(20)).toBeLessThanOrEqual(0.85);
  });

  it("thickens as visibility drops, and follows the fog limits in lib/plan/config.ts", () => {
    for (let v = 3000; v > 0; v -= 10) expect(fogOpacity(v - 10)).toBeGreaterThanOrEqual(fogOpacity(v));
    expect(fogStep(FOG_VISIBILITY_M).level).not.toBe(fogStep(FOG_VISIBILITY_M - 1).level);
    expect(fogStep(DENSE_FOG_VISIBILITY_M).level).not.toBe(fogStep(DENSE_FOG_VISIBILITY_M - 1).level);
    expect(fogStep(FOG_VISIBILITY_M - 1).level).toBe("fog");
    expect(fogStep(DENSE_FOG_VISIBILITY_M - 1).level).toBe("dense");
  });

  it("no visibility data draws no fog", () => {
    expect(fogOpacity(null)).toBe(0);
  });
});
