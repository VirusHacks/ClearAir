import { describe, expect, it } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "./fixtures";
import { planTrip } from "./trip";
import { verdict, type WhatIfOption } from "./whatif";
import type { TripAnswer } from "./types";
import { WHATIF, whatIfVerdictText } from "./copy";

const base = planTrip({ from: LAJPAT, to: CP, mode: "walk", leaveAt: null, metro: METRO, snapshot: snapshot(), now: NOW });

/** A real answer with the air, minutes and evidence replaced for one scenario. */
function answer(aqi: number | null, open: number, patch: Partial<TripAnswer["evidence"]> = {}, basis: "now" | "forecast" = "now"): TripAnswer {
  const category = aqi == null ? null : aqi > 400 ? "Severe" : aqi > 300 ? "Very Poor" : aqi > 200 ? "Poor" : "Moderate";
  return {
    ...base,
    trip: { ...base.trip, openMinutes: open },
    air: { ...base.air, basis, worst: aqi == null ? null : { aqi, category: category! } },
    evidence: { ...base.evidence, level: "medium", ...patch },
  };
}
const row = (a: TripAnswer | null, status: WhatIfOption["status"] = "ready", leaveAt: string | null = null): WhatIfOption => ({
  mode: "walk",
  leaveAt,
  answer: a,
  status,
});

describe("what if", () => {
  it("names an enclosed mode that keeps the same air with fewer minutes outdoors", () => {
    const v = verdict("mode", [row(answer(350, 40)), row(answer(352, 22)), row(answer(350, 38))]);
    expect(v).toEqual({ kind: "better", index: 1, reason: "open" });
  });

  it("names the earliest later hour that is at least one category better", () => {
    const v = verdict("time", [row(answer(350, 40)), row(answer(330, 40, {}, "forecast")), row(answer(280, 40, {}, "forecast")), row(answer(250, 40, {}, "forecast"))]);
    expect(v).toEqual({ kind: "better", index: 2, reason: "category" });
  });

  it("gives no winner when the current plan has no reliable reading", () => {
    const v = verdict("mode", [row(answer(null, 40, { level: "unavailable" })), row(answer(120, 0))]);
    expect(v.kind).toBe("unreliable");
  });

  it("never lets an unreliable or failed option win, and says coverage was partial", () => {
    const v = verdict("mode", [row(answer(350, 40)), row(answer(120, 0, { level: "low" })), row(null, "error")]);
    expect(v.kind).toBe("partial");
  });

  it("does not suggest a later hour from a stale forecast", () => {
    const stale = { ...answer(150, 40, {}, "forecast") };
    stale.air = { ...stale.air, forecastIssuedAt: new Date(Date.parse(stale.generatedAt) - 13 * 3600_000).toISOString() };
    expect(verdict("time", [row(answer(350, 40)), row(stale)]).kind).toBe("partial");
  });

  it("reports a tie between modes instead of picking one", () => {
    const v = verdict("mode", [row(answer(350, 40)), row(answer(350, 0)), row(answer(350, 0))]);
    expect(v).toEqual({ kind: "tie", indexes: [1, 2] });
  });

  it("waits for every option before judging and keeps a near-identical option from winning", () => {
    expect(verdict("mode", [row(answer(350, 40)), row(null, "loading")]).kind).toBe("pending");
    expect(verdict("mode", [row(answer(350, 40)), row(answer(350, 37))]).kind).toBe("current");
  });

  it("explains every verdict in plain words without percentages", () => {
    const texts = [
      whatIfVerdictText({ kind: "better", index: 1, reason: "open" }, "Metro", 18),
      whatIfVerdictText({ kind: "better", index: 1, reason: "category" }, "10:30 am", 0),
      whatIfVerdictText({ kind: "tie", indexes: [1, 2] }, "Bus or Car", 40),
      ...(["current", "unreliable", "partial", "pending"] as const).map((kind) => whatIfVerdictText({ kind }, "", 0)),
    ];
    for (const text of texts) {
      expect(text).toBeTruthy();
      expect(text).not.toMatch(/%|safe|healthy|clean air/i);
    }
    expect(texts[0]).toContain("18 min");
    expect(WHATIF.title).toBeTruthy();
  });
});
