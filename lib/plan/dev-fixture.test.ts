import { describe, expect, it } from "vitest";
import { concentrationForIndex } from "../aqi";
import { DEV_FIXTURES, devFixture, fixtureSnapshot } from "./dev-fixture";
import { tripResponse } from "./handler";
import type { TripAnswer } from "./types";

const NOW = new Date("2026-12-19T02:30:00Z");
const query = { from: "28.567,77.243", to: "28.632,77.219", mode: "auto" };
const answer = async (fixture: string, env = "development") => {
  const f = devFixture({ ...query, fixture }, env, NOW);
  if (!f || "error" in f) throw new Error("no fixture");
  return (await tripResponse(query, { now: NOW, snapshot: async () => f.snapshot, test: f.test })).body as TripAnswer;
};

describe("development fixtures", () => {
  it("are off unless asked for", () => {
    expect(devFixture(query, "development", NOW)).toBeNull();
  });

  it("can never be enabled outside development", () => {
    for (const env of ["production", "test", undefined]) {
      expect(devFixture({ ...query, fixture: "very-poor" }, env, NOW)).toEqual({ error: expect.stringMatching(/development/) });
    }
  });

  it("rejects unknown names", () => {
    expect(devFixture({ ...query, fixture: "apocalypse" }, "development", NOW)).toEqual({ error: expect.stringMatching(/clean|very-poor/) });
  });

  it.each([
    ["clean", 50],
    ["poor", 200],
    ["very-poor", 400],
  ] as const)("%s puts the trip at about AQI %i, with fresh High evidence", async (name, aqi) => {
    const a = await answer(name);
    expect(a.evidence.level).toBe("high");
    expect(Math.abs(a.air.worst!.aqi - aqi)).toBeLessThanOrEqual(25);
  });

  it("very-poor-fog adds 100 m visibility; the plain fixtures are clear", async () => {
    const foggy = await answer("very-poor-fog");
    const clear = await answer("very-poor");
    expect(foggy.timeline[0].visibilityM).toBe(100);
    expect(foggy.fog.level).toBe("dense");
    expect(clear.timeline[0].visibilityM).toBeGreaterThan(5000);
    // Fog is separate: the air is the same.
    expect(foggy.air).toEqual(clear.air);
  });

  it("is labelled as test data in the answer and its sources", async () => {
    const a = await answer("very-poor");
    expect(a.test).toEqual({ fixture: "very-poor", label: expect.stringMatching(/test data/i) });
    expect(a.sources.some((s) => /test data/i.test(s.label))).toBe(true);
  });

  it("follows a daily curve, so 'later today' differs from now", async () => {
    const a = await answer("very-poor");
    const values = a.timeline.map((h) => h.worst?.aqi);
    expect(new Set(values).size).toBeGreaterThan(3);
  });

  it("fixtures are fresh at any time they are asked for", () => {
    for (const name of DEV_FIXTURES) {
      const later = new Date("2027-03-01T12:00:00Z");
      const s = fixtureSnapshot(name, later);
      expect(s.generatedAt).toBe(later.toISOString());
      for (const st of s.stations) expect(later.getTime() - Date.parse(st.observedAt)).toBeLessThanOrEqual(30 * 60_000);
    }
  });

  it("clean is the AQI 50 the clean-day comparison uses", () => {
    expect(fixtureSnapshot("clean", NOW).stations[0].pm25).toBeCloseTo(concentrationForIndex("PM2.5", 50), -1);
  });
});
