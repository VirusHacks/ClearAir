import { describe, expect, it } from "vitest";
import type { PlannedAction } from "./actions";
import { MAP_TEXT, SCHOOL_TEXT, SCHOOL_NOTE, TEST_DATA_LABEL, actionText, clock, duration, evidenceText, fogText, fogValue, headline, reasons, routeWorst, schoolText, sliderValue, smogValue, stationPinText, viewBasis } from "./copy";
import { METRO } from "./fixtures";
import type { FogResult } from "./fog";
import { TRIP_MODES } from "./config";
import type { EvidenceLevel } from "./types";

const fogR = (level: FogResult["level"], until: string | null = null): FogResult => ({ level, until, minVisibilityM: 150, basis: "forecast", source: "open-meteo", issuedAt: null });

describe("time words", () => {
  it("clock is India time, short", () => {
    expect(clock(new Date("2026-12-19T03:30:00Z"))).toBe("9 am");
    expect(clock(new Date("2026-12-19T05:00:00Z"))).toBe("10:30 am");
    expect(clock(new Date("2026-12-19T06:30:00Z"))).toBe("12 pm");
    expect(clock(new Date("2026-12-19T18:30:00Z"))).toBe("12 am");
  });

  it("duration", () => {
    expect(duration(20)).toBe("20 min");
    expect(duration(100)).toBe("1 h 40 min");
    expect(duration(120)).toBe("2 h");
  });
});

describe("card lines", () => {
  it("matches the card in EXPERIENCE.md", () => {
    expect(headline({ aqi: 342, category: "Very Poor" }, null)).toBe("Very Poor on your trip");
    expect(headline(null, null)).toBe("No reliable reading");
    expect(actionText({ kind: "mask", openMinutes: 12, mode: "metro" }, { metroRide: true })).toBe("Mask on (N95) for the 12-min walk to and from the metro");
    expect(fogText(fogR("dense", "2026-12-19T03:30:00Z"))).toBe("Dense fog until 9 am: take care crossing; buses may be slow");
    expect(fogText(fogR("fog"))).toBe("Fog: take care on roads");
    expect(actionText({ kind: "leave-later", hoursLater: 2, leaveAt: new Date("2026-12-19T05:00:00Z"), aqi: 280, levelsBetter: 1 }, { metroRide: false })).toBe(
      "Leave at 10:30 am? Air one level better (forecast)",
    );
    expect(evidenceText("high", 3, 20, false)).toBe("3 stations on your route, read 20 min ago");
  });

  it("says when the whole trip is in the open", () => {
    expect(reasons.open(33, 33)).toBe("All 33 min are in the open air.");
    expect(reasons.open(11, 33)).toBe("11 min of the 33 min are in the open air.");
    expect(reasons.open(0, 33)).toBe("The whole trip is enclosed.");
  });

  it("map legend lines name their basis", () => {
    expect(smogValue(245.4, "now")).toBe("PM2.5 245 µg/m³ on your route (stations)");
    expect(smogValue(245.4, "forecast")).toMatch(/\(forecast\)$/);
    expect(fogValue(100)).toBe("Visibility 100 m (forecast)");
    expect(viewBasis("forecast", "2026-12-19T13:30:00Z")).toBe("Forecast for 7 pm");
    expect(viewBasis("clean", "")).toMatch(/not a forecast/);
    expect(stationPinText(342, "Very Poor", 40)).toBe("Very Poor 342 · read 40 min ago");
  });

  it("labels a forecast as a forecast", () => {
    expect(headline({ aqi: 342, category: "Very Poor" }, new Date("2026-12-19T05:00:00Z"))).toBe("Very Poor on your trip (forecast for 10:30 am)");
  });

  it("missing fog data never reads as no fog", () => {
    expect(fogText(fogR("unknown"))).toBe("Fog forecast unavailable");
    expect(fogText(fogR("clear"))).not.toBe(fogText(fogR("unknown")));
  });
});

describe("words", () => {
  /** Every sentence copy.ts can produce, from every branch. */
  function allSentences(): string[] {
    const out: string[] = [];
    const evidence: EvidenceLevel[] = ["high", "medium", "low", "unavailable"];
    out.push(headline({ aqi: 50, category: "Good" }, null), headline({ aqi: 450, category: "Severe" }, new Date()), headline(null, null));
    const actions: PlannedAction[] = [
      ...TRIP_MODES.map((mode) => ({ kind: "mask" as const, openMinutes: 10, mode })),
      { kind: "enclosed", from: METRO[0], to: METRO[1] },
      { kind: "leave-later", hoursLater: 1, leaveAt: new Date(), aqi: 100, levelsBetter: 2 },
    ];
    for (const a of actions) out.push(actionText(a, { metroRide: true }), actionText(a, { metroRide: false }));
    for (const l of ["clear", "fog", "dense", "unknown"] as const) out.push(fogText(fogR(l, "2026-12-19T03:30:00Z")), fogText(fogR(l)), reasons.fog(fogR(l)));
    for (const e of evidence) out.push(evidenceText(e, 1, 30, false), evidenceText(e, 4, 130, true), reasons.noAdvice(e));
    out.push(...Object.values(SCHOOL_TEXT), schoolText(null), SCHOOL_NOTE);
    out.push(
      reasons.air({ aqi: 300, category: "Poor" }, { aqi: 250, category: "Poor" }, 30, "high", null),
      reasons.air({ aqi: 300, category: "Poor" }, { aqi: 250, category: "Poor" }, 30, "medium", new Date()),
      reasons.open(10, 30),
      reasons.open(0, 30),
      reasons.leaveLaterGiven(2, 180, "Moderate"),
      reasons.estimate(320, "Very Poor", "model"),
      reasons.estimate(320, "Very Poor", "far-stations"),
      reasons.route("amazon-location"),
      reasons.route("straight-line"),
    );
    for (const v of Object.values(reasons)) if (typeof v === "string") out.push(v);
    out.push(...Object.values(MAP_TEXT), TEST_DATA_LABEL);
    for (const b of ["now", "forecast", "clean"] as const) out.push(smogValue(120, b), viewBasis(b, "2026-12-19T13:30:00Z"));
    out.push(smogValue(null, "now"), fogValue(100), fogValue(4500), fogValue(20_000), fogValue(null), routeWorst({ aqi: 342, category: "Very Poor" }), routeWorst(null));
    out.push(sliderValue("later", 0, "2026-12-19T13:30:00Z"), sliderValue("later", 3, "2026-12-19T13:30:00Z"), sliderValue("clean", 0, ""), sliderValue("clean", 1, ""), stationPinText(342, "Very Poor", 40));
    return out;
  }

  it("never says safe, healthy or clean air", () => {
    const sentences = allSentences();
    expect(sentences.length).toBeGreaterThan(50);
    for (const s of sentences) expect(s).not.toMatch(/\bsafe|\bhealthy|clean air|unsafe/i);
  });

  it("produces no empty or undefined text", () => {
    for (const s of allSentences()) {
      expect(s.trim().length).toBeGreaterThan(0);
      expect(s).not.toMatch(/undefined|NaN|null/);
    }
  });
});

it("distinguishes forecasts after midnight in India from later today", () => {
  const now = "2026-12-19T18:00:00Z";
  const tomorrow = "2026-12-19T19:00:00Z";
  expect(sliderValue("later", 1, tomorrow, now)).toMatch(/tomorrow/i);
  expect(viewBasis("forecast", tomorrow, now)).toMatch(/tomorrow/i);
  expect(viewBasis("forecast", now, "2026-12-19T17:30:00Z")).not.toMatch(/tomorrow/i);
});

it("shows the source and age for both forecasts independently of the slider time", async () => {
  const { forecastSource } = await import("./copy");
  expect(forecastSource("CAMS", "2026-12-19T01:30:00Z", "2026-12-19T02:00:00Z")).toMatch(/CAMS.*30 min ago/);
  expect(forecastSource("Open-Meteo", "2026-12-19T01:55:00Z", "2026-12-19T02:00:00Z")).toMatch(/Open-Meteo.*5 min ago/);
  expect(forecastSource("CAMS", null, "2026-12-19T02:00:00Z")).not.toMatch(/0 min|NaN/);
});

it("uses the next occurrence of a leave time in India", async () => {
  const { nextDeparture } = await import("./copy");
  expect(nextDeparture("08:15", new Date("2026-12-18T11:00:00Z"))).toBe("2026-12-19T02:45:00.000Z");
  expect(nextDeparture("17:15", new Date("2026-12-18T11:00:00Z"))).toBe("2026-12-18T11:45:00.000Z");
});
