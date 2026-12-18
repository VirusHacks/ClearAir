import { describe, expect, it } from "vitest";
import { NOW } from "./fixtures";
import { parseTripQuery } from "./request";

const q = (over: Record<string, string | undefined> = {}) => ({ from: "28.567,77.243", to: "28.632,77.219", mode: "auto", ...over });

describe("parseTripQuery", () => {
  it("accepts a trip in Delhi with coordinates at 3 decimals or fewer", () => {
    const r = parseTripQuery(q({ from: "28.5,77.24" }), NOW);
    expect(r).toEqual({ ok: true, value: { from: { lat: 28.5, lon: 77.24 }, to: { lat: 28.632, lon: 77.219 }, mode: "auto", leaveAt: null } });
  });

  it.each(["28.5671,77.243", "28.567,77.2431", "28.567, 77.243", "28.567", "abc,def", "", "28.567,77.243,1", "1e1,77.2"])("rejects from=%j", (from) => {
    const r = parseTripQuery(q({ from }), NOW);
    expect(r.ok).toBe(false);
  });

  it("explains the 3-decimal rule", () => {
    const r = parseTripQuery(q({ to: "28.6321,77.219" }), NOW);
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/3 decimal/) });
  });

  it("rejects places outside Delhi", () => {
    expect(parseTripQuery(q({ to: "19.076,72.877" }), NOW)).toMatchObject({ ok: false, error: expect.stringMatching(/Delhi/) });
  });

  it("requires from and to", () => {
    expect(parseTripQuery(q({ from: undefined }), NOW).ok).toBe(false);
    expect(parseTripQuery(q({ to: undefined }), NOW).ok).toBe(false);
  });

  it("defaults the mode to metro and rejects unknown modes", () => {
    expect(parseTripQuery(q({ mode: undefined }), NOW)).toMatchObject({ ok: true, value: { mode: "metro" } });
    expect(parseTripQuery(q({ mode: "cycle" }), NOW).ok).toBe(false);
  });

  it("takes an ISO leave time, allows a past one, and refuses one beyond the forecast", () => {
    expect(parseTripQuery(q({ leave: "2026-12-19T05:00:00Z" }), NOW)).toMatchObject({ ok: true, value: { leaveAt: new Date("2026-12-19T05:00:00Z") } });
    expect(parseTripQuery(q({ leave: "2026-12-18T05:00:00Z" }), NOW).ok).toBe(true);
    expect(parseTripQuery(q({ leave: "2026-12-21T05:00:00Z" }), NOW)).toMatchObject({ ok: false, error: expect.stringMatching(/24 h/) });
    expect(parseTripQuery(q({ leave: "tomorrow" }), NOW).ok).toBe(false);
  });
});
