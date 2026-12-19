import { describe, expect, it } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "../plan/fixtures";
import { planTrip } from "../plan/trip";
import { DISTRICTS } from "./districts";
import { tripCold } from "./trip";
import type { ColdForecast } from "../../types/live";

const at = (h: number) => new Date(NOW.getTime() + h * 3600_000).toISOString();
const forecast = (feels: number[], min = 3.5): ColdForecast => ({
  kind: "forecast", source: "open-meteo", issuedAt: NOW.toISOString(),
  points: DISTRICTS.map((d) => ({ id: d.id, at: d.centroid, minTonightC: min, hourly: feels.map((f, i) => ({ time: at(i - 0.5), tempC: f + 2, feelsLikeC: f, windMs: 2 })) })),
});

describe("cold on a trip", () => {
  it("gives the feels-like range over the trip and counts open minutes when layers are advised", () => {
    const c = tripCold(forecast([4, 3, 9]), LAJPAT, CP, NOW, 50, 40)!;
    expect(c).toMatchObject({ feelsLikeMinC: 3, feelsLikeMaxC: 4, layers: true, coldMinutes: 40, level: "cold-wave" });
    expect(c.text).toBe("Wear layers; cover your head and hands");
  });

  it("counts no cold minutes on a mild trip", () => {
    const c = tripCold(forecast([14, 15], 12), LAJPAT, CP, NOW, 30, 30)!;
    expect(c).toMatchObject({ layers: false, coldMinutes: 0, level: "cool" });
  });

  it("is null without a forecast", () => {
    expect(tripCold(undefined, LAJPAT, CP, NOW, 30, 30)).toBeNull();
    expect(tripCold(null, LAJPAT, CP, NOW, 30, 30)).toBeNull();
  });

  it("never changes the air, the actions or the fog of the trip", () => {
    const base = snapshot();
    const without = planTrip({ from: LAJPAT, to: CP, mode: "walk", leaveAt: null, now: NOW, snapshot: base, metro: METRO });
    const withCold = planTrip({ from: LAJPAT, to: CP, mode: "walk", leaveAt: null, now: NOW, snapshot: { ...base, cold: forecast([2, 2]) }, metro: METRO });
    expect(withCold.cold?.layers).toBe(true);
    expect(without.cold).toBeNull();
    expect({ ...withCold, cold: null }).toEqual({ ...without, cold: null });
  });
});

it("ignores a cold forecast more than 12 hours old, judged at planning time", () => {
  const later = new Date(NOW.getTime() + 13 * 3600_000);
  expect(tripCold(forecast([2, 2]), LAJPAT, CP, later, 30, 30, later)).toBeNull();
  // A fresh forecast still answers for a departure 13 hours ahead.
  const ahead = forecast(Array.from({ length: 16 }, () => 2));
  expect(tripCold(ahead, LAJPAT, CP, later, 30, 30, NOW)?.layers).toBe(true);
});
