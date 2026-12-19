import { describe, expect, it } from "vitest";
import body from "./fixtures/cold.json";
import { parseColdForecast } from "./open-meteo";

const points = [
  { id: "new-delhi", at: { lat: 28.594, lon: 77.164 } },
  { id: "outer-north-delhi", at: { lat: 28.774, lon: 77.06 } },
];
// 08:30 IST: "tonight" is 18:00 IST today to 08:00 IST tomorrow.
const now = new Date("2026-12-19T03:00:00Z");

describe("cold forecast", () => {
  it("keeps one series per district from the current hour, labelled as a forecast", () => {
    const f = parseColdForecast(body, points, now);
    expect(f).toMatchObject({ kind: "forecast", source: "open-meteo", issuedAt: now.toISOString() });
    expect(f.points.map((p) => p.id)).toEqual(["new-delhi", "outer-north-delhi"]);
    expect(f.points[0].hourly[0]).toEqual({ time: "2026-12-19T03:00:00.000Z", tempC: 10.6, feelsLikeC: 8.9, windMs: 1.7 });
    expect(f.points[0].hourly.length).toBeLessThanOrEqual(25);
  });

  it("takes tonight's minimum over 18:00–08:00 IST", () => {
    const f = parseColdForecast(body, points, now);
    expect(f.points.map((p) => p.minTonightC)).toEqual([10.7, 9.5]);
  });

  it("uses the current night before 08:00 IST", () => {
    const early = parseColdForecast(body, points, new Date("2026-12-19T00:30:00Z"));
    const window = body[0].hourly.temperature_2m.slice(0, 3);
    expect(early.points[0].minTonightC).toBe(Math.min(...window));
  });

  it("keeps missing values as unknown, never zero", () => {
    const broken = [{ hourly: { time: body[0].hourly.time, temperature_2m: body[0].hourly.temperature_2m.map(() => null) } }, body[1]];
    const f = parseColdForecast(broken, points, now);
    expect(f.points[0].hourly[0]).toMatchObject({ tempC: null, feelsLikeC: null, windMs: null });
    expect(f.points[0].minTonightC).toBeNull();
  });
});
