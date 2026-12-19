import { describe, expect, it } from "vitest";
import type { LiveSnapshot } from "../../types/live";
import { DISTRICTS } from "./districts";
import { cityWinterResponse, sheltersResponse, winterResponse, type WinterDeps } from "./handler";
import type { ShelterData } from "./shelters";
import { WARM_PLACES } from "./warm";

const NOW = new Date("2026-12-19T16:30:00Z"); // 10 pm IST
const hour = (h: number, tempC: number | null, feelsLikeC: number | null) => ({ time: new Date(Date.UTC(2026, 11, 19, h)).toISOString(), tempC, feelsLikeC, windMs: 2 });
const snapshot = (cold: LiveSnapshot["cold"]): LiveSnapshot => ({
  version: 1, city: "delhi", generatedAt: NOW.toISOString(), pipeline: "local", sources: [], stations: [], zones: [], weather: null, measuredZones: 0, cold,
});
const coldWave = snapshot({
  kind: "forecast", source: "open-meteo", issuedAt: "2026-12-19T16:00:00.000Z",
  points: DISTRICTS.map((d) => ({ id: d.id, at: d.centroid, minTonightC: 3.4, hourly: [hour(16, 6, 3.5), hour(17, 5, 2.8)] })),
});
const shelters: ShelterData = {
  reportedAt: "2026-12-19T03:12:20.000Z", fetchedAt: "2026-12-19T04:00:00.000Z",
  shelters: [
    { nsid: 1, code: "001", name: "Delhi Gate", section: "building", capacity: 150, for: "general", district: "old-delhi", location: { lat: 28.642, lon: 77.239 }, lastNight: { date: "2026-12-18", used: 66 } },
    { nsid: 2, code: "002", name: "Women Shelter", section: "porta-cabin", capacity: 50, for: "women", district: "new-delhi", location: { lat: 28.6, lon: 77.22 }, lastNight: null },
    { nsid: 3, code: "003", name: "Tent", section: "tent", capacity: 40, for: "general", district: null, location: null, lastNight: { date: "2026-12-18", used: 30 } },
  ],
};
const deps = (over: Partial<WinterDeps> = {}): WinterDeps => ({ now: NOW, snapshot: async () => coldWave, shelters: async () => shelters, warm: WARM_PLACES, ...over });
const GATE = { at: "28.613,77.229" };

describe("winter answer", () => {
  it("answers India Gate with its district, tonight's cold, nearest shelters and warm places, and helplines", async () => {
    const { status, body } = await winterResponse(GATE, deps());
    expect(status).toBe(200);
    if (status !== 200) return;
    expect(body.district.name).toMatch(/New Delhi/);
    expect(body.cold).toMatchObject({ level: "cold-wave", nowC: 6, feelsLikeC: 3.5, minTonightC: 3.4, layers: true, source: "Open-Meteo", basis: "forecast" });
    expect(body.text.level.en).toBe("Cold wave tonight");
    expect(body.text.level.hi).toBeTruthy();
    expect(body.shelters.map((s) => s.nsid)).toEqual([2, 1]);
    expect(body.shelters[1].lastNightText.en).toBe("66 of 150 beds used on the night of 18 Dec (DUSIB)");
    expect(body.shelters[0].lastNightText.en).toBe("No report this week");
    expect(body.warmPlaces).toHaveLength(5);
    expect(body.warmPlaces[0].distanceKm).toBeLessThanOrEqual(body.warmPlaces[4].distanceKm);
    expect(body.helplines[0].phone).toBe("14461");
    expect(body.sheltersAgeHours).toBe(13.3);
  });

  it("refuses unrounded points and points outside Delhi", async () => {
    expect((await winterResponse({ at: "28.6129,77.2295" }, deps())).status).toBe(400);
    expect((await winterResponse({ at: "19.07,72.87" }, deps())).status).toBe(400);
    expect((await winterResponse({}, deps())).status).toBe(400);
  });

  it("says the cold is unknown, never mild, without a forecast, and still lists help", async () => {
    for (const snap of [snapshot(undefined), snapshot(null), null]) {
      const res = await winterResponse(GATE, deps({ snapshot: async () => snap }));
      if (res.status !== 200) throw new Error("expected 200");
      expect(res.body.cold).toBeNull();
      expect(res.body.text.level.en).toBe("No cold forecast right now");
      expect(res.body.text.layers).toBeNull();
      expect(res.body.shelters.length).toBeGreaterThan(0);
      expect(res.body.helplines.length).toBeGreaterThan(0);
    }
  });

  it("still answers with helplines and warm places when there has never been shelter data", async () => {
    const res = await winterResponse(GATE, deps({ shelters: async () => null }));
    if (res.status !== 200) throw new Error("expected 200");
    expect(res.body.shelters).toEqual([]);
    expect(res.body.sheltersReportedAt).toBeNull();
    expect(res.body.warmPlaces.length).toBe(5);
  });

  it("labels development fixtures as test data", async () => {
    const res = await winterResponse(GATE, deps({ test: { fixture: "cold-wave", label: "Test data, not a real reading" } }));
    if (res.status !== 200) throw new Error("expected 200");
    expect(res.body.test?.fixture).toBe("cold-wave");
  });
});

describe("city summary and shelter list", () => {
  it("lists every district with tonight's cold, shelter count and beds used last night", async () => {
    const body = await cityWinterResponse(deps());
    expect(body.districts).toHaveLength(DISTRICTS.length);
    const old = body.districts.find((d) => d.id === "old-delhi")!;
    expect(old).toMatchObject({ shelters: 1, capacity: 150, usedLastNight: 66, cold: { level: "cold-wave", minTonightC: 3.4 } });
    expect(body.unlocatedShelters).toBe(1);
  });

  it("lists all shelters, the unlocated ones included and marked", async () => {
    const body = await sheltersResponse(deps());
    expect(body.shelters).toHaveLength(3);
    expect(body.shelters.find((s) => s.nsid === 3)?.location).toBeNull();
    expect(body.attribution).toMatch(/DUSIB/);
  });
});

describe("stale cold forecasts", () => {
  it("treats a forecast more than 12 hours old as unknown, never as current", async () => {
    const old = new Date(NOW.getTime() + 13 * 3600_000);
    const res = await winterResponse(GATE, deps({ now: old }));
    if (res.status !== 200) throw new Error("expected 200");
    expect(res.body.cold).toBeNull();
    expect(res.body.text.level.en).toBe("No cold forecast right now");
    const city = await cityWinterResponse(deps({ now: old }));
    expect(city.districts.every((d) => d.cold === null)).toBe(true);
  });
});
