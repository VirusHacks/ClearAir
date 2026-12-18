import { expect, it } from "vitest";
import { winterAir } from "./winter";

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
