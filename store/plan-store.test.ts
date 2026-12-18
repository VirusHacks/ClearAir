import { describe, expect, it, vi } from "vitest";
import { CLEAN_DAY_AQI, CLEAN_DAY_PM25 } from "../lib/design/tokens";
import { planTrip } from "../lib/plan/trip";
import { CP, LAJPAT, METRO, NOW, fog, snapshot } from "../lib/plan/fixtures";
import { airView, rememberedPlan, usePlanStore, roundPoint, tripFromParams, tripQuery } from "./plan-store";

const answer = planTrip({ from: LAJPAT, to: CP, mode: "auto", leaveAt: null, now: NOW, snapshot: snapshot({ fog: fog([100, 300, ...Array(23).fill(8000)]) }), metro: METRO });

describe("trip input", () => {
  it("rounds coordinates to 3 decimals (about 100 m) before anything is kept or sent", () => {
    expect(roundPoint({ lat: 28.56789, lon: 77.24312 })).toEqual({ lat: 28.568, lon: 77.243 });
  });

  it("builds the /api/trip query from rounded coordinates only", () => {
    expect(tripQuery({ from: { lat: 28.56789, lon: 77.24312 }, to: CP, mode: "metro", leaveAt: null })).toBe("from=28.568%2C77.243&to=28.632%2C77.219&mode=metro");
    expect(tripQuery({ from: LAJPAT, to: CP, mode: "auto", leaveAt: "2026-12-19T05:00:00.000Z" }, "very-poor")).toBe(
      "from=28.567%2C77.243&to=28.632%2C77.219&mode=auto&leave=2026-12-19T05%3A00%3A00.000Z&fixture=very-poor",
    );
    expect(tripQuery({ from: null, to: CP, mode: "auto", leaveAt: null })).toBeNull();
  });

  it("reads a trip from the page URL (testing only), rounding and ignoring junk", () => {
    const t = tripFromParams(new URLSearchParams("from=28.56712,77.2431&to=28.632,77.219&mode=walk&fixture=poor"));
    expect(t).toEqual({ trip: { from: { lat: 28.567, lon: 77.243 }, to: { lat: 28.632, lon: 77.219 }, mode: "walk" }, fixture: "poor" });
    expect(tripFromParams(new URLSearchParams("from=abc&to=28.632,77.219"))).toBeNull();
    expect(tripFromParams(new URLSearchParams("from=28.5,77.2&to=28.6,77.2&mode=rocket"))?.trip.mode).toBeUndefined();
  });
});

describe("airView: what the scene draws for the slider position", () => {
  it("now: the answer's points, its PM2.5 and this hour's visibility", () => {
    const v = airView(answer, { kind: "later", index: 0 })!;
    expect(v.basis).toBe("now");
    expect(v.samples).toEqual(answer.timeline[0].samples);
    expect(v.pm25).toBe(answer.timeline[0].pm25);
    expect(v.visibilityM).toBe(100);
  });

  it("later today: a forecast hour, labelled forecast", () => {
    const v = airView(answer, { kind: "later", index: 1 })!;
    expect(v.basis).toBe("forecast");
    expect(v.time).toBe(answer.timeline[1].time);
    expect(v.visibilityM).toBe(300);
  });

  it("clamps the slider to the timeline", () => {
    expect(airView(answer, { kind: "later", index: 999 })!.time).toBe(answer.timeline[answer.timeline.length - 1].time);
  });

  it("clean day: the same view at AQI 50, fog unchanged, labelled as an illustration", () => {
    const v = airView(answer, { kind: "clean", index: 1 })!;
    expect(v.basis).toBe("clean");
    expect(v.samples.every((s) => s.aqi === CLEAN_DAY_AQI && s.pm25 === CLEAN_DAY_PM25)).toBe(true);
    expect(v.pm25).toBe(CLEAN_DAY_PM25);
    expect(v.visibilityM).toBe(airView(answer, { kind: "later", index: 0 })!.visibilityM);
    expect(airView(answer, { kind: "clean", index: 0 })!.basis).toBe("now");
  });

  it("nothing to draw without an answer", () => {
    expect(airView(null, { kind: "later", index: 0 })).toBeNull();
  });
});

it("never substitutes a green comparison route for missing readings", () => {
  const missing = planTrip({ from: LAJPAT, to: CP, mode: "auto", leaveAt: null, now: NOW, snapshot: null, metro: METRO });
  const view = airView(missing, { kind: "clean", index: 1 })!;
  expect(view.worst).toBeNull();
  expect(view.samples.every((s) => s.aqi === null)).toBe(true);
});

it("sends school purpose only for a school destination", () => {
  expect(tripQuery({ from: LAJPAT, to: CP, mode: "walk", leaveAt: null, purpose: "school" })).toContain("purpose=school");
});

describe("home on this device", () => {
  it("keeps purpose and departure from a manual link", () => {
    const params = new URLSearchParams("from=28.613,77.229&to=28.632,77.219&purpose=school&leave=2026-12-19T03:00:00Z");
    expect(tripFromParams(params)?.trip).toMatchObject({ purpose: "school", leaveAt: "2026-12-19T03:00:00.000Z" });
  });

  it("remembers a destination but never the device origin, including after saving School", () => {
    const state = usePlanStore.getState();
    state.setTrip({ from: LAJPAT, gps: true, to: CP });
    state.savePlace("school");
    const saved = rememberedPlan(usePlanStore.getState());
    expect(saved.trip).toMatchObject({ from: null, gps: true, to: CP, purpose: "school" });
    expect(saved.places).toEqual({ school: CP });
    state.setTrip({ from: { lat: 28.61324, lon: 77.22912 } });
    expect(rememberedPlan(usePlanStore.getState()).trip).toMatchObject({ from: { lat: 28.613, lon: 77.229 }, gps: false });
  });

  it("clears the plan and saved places even if a pending answer arrives afterwards", async () => {
    const state = usePlanStore.getState();
    state.setTrip({ from: LAJPAT, to: CP, mode: "walk" });
    state.savePlace("office");
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { finish = resolve; }));
    try {
      const loading = state.load();
      expect(usePlanStore.getState().status).toBe("loading");
      state.clearPlan();
      finish(Response.json(answer));
      await loading;
      expect(usePlanStore.getState()).toMatchObject({
        places: {}, trip: { from: null, to: null, leaveAt: null, mode: "metro" }, answer: null, status: "empty",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it("removes the current advice when the device loses connectivity and permits retry", async () => {
  const s = usePlanStore.getState();
  s.setTrip({ from: LAJPAT, to: CP });

  vi.stubGlobal("fetch", async () => Response.json(answer));
  try {
    await s.load();
    expect(usePlanStore.getState().answer).toEqual(answer);
    s.disconnect();
    expect(usePlanStore.getState()).toMatchObject({ status: "offline", answer: null });
    await s.load();
    expect(usePlanStore.getState().status).toBe("ready");
  } finally {
    vi.unstubAllGlobals();
  }
});
