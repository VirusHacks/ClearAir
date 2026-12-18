import { expect, it } from "vitest";
import { getAqiColor } from "../aqi";
import { AQI_COLORS } from "../design/tokens";
import { UNKNOWN_SEGMENT, segmentColour, winterAir } from "./winter";

it("keeps illustrated mist independent of particulate matter and forecast data", () => {
  const forecast = winterAir(235, 8000, false);
  const winter = winterAir(235, 8000, true);
  expect(winter.haze).toBe(forecast.haze);
  expect(winter.particles).toBe(forecast.particles);
  expect(winter.mist).toBeGreaterThan(forecast.mist);
  expect(winter.mist).toBe(winterAir(20, 100, false).mist);
  expect(winterAir(null, null, false)).toMatchObject({ unknown: true, particles: 0, mist: 0 });
  expect(winterAir(235, 30, false).mist).toBeGreaterThan(winter.mist);
});

it("draws illustrative particles only on the particle layer and never changes haze, mist or AQI", () => {
  const particles = winterAir(235, 150, false, "particles");
  for (const layer of ["natural", "aqi"] as const) {
    const other = winterAir(235, 150, false, layer);
    expect(other.particles).toBe(0);
    expect(other.haze).toBe(particles.haze);
    expect(other.mist).toBe(particles.mist);
  }
  expect(particles.particles).toBeGreaterThan(0);
});

it("colours the AQI overlay by reading and leaves gaps grey, never an air colour", () => {
  expect(segmentColour(350)).toBe(getAqiColor(350));
  expect(segmentColour(null)).toBe(UNKNOWN_SEGMENT);
  expect(Object.values(AQI_COLORS).map((c) => c.color)).not.toContain(UNKNOWN_SEGMENT);
});
