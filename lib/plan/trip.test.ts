import { describe, expect, it } from "vitest";
import { CP, LAJPAT, METRO, NOW, ROUTE_STATIONS, fog, snapshot, station, zone } from "./fixtures";
import { planTrip, type PlanInput } from "./trip";
import type { TripAnswer } from "./types";

const plan = (over: Partial<PlanInput> = {}) => planTrip({ from: LAJPAT, to: CP, mode: "auto", leaveAt: null, now: NOW, snapshot: snapshot(), metro: METRO, ...over });
const kinds = (a: TripAnswer) => a.actions.map((x) => x.kind);
const ZONE_IDS = ["z-cp", "z-ig", "z-lg", "z-hk", "z-np", "z-ndls", "z-cc", "z-rf", "z-kg", "z-yb", "z-ln", "z-an", "z-mv", "z-qm", "z-mp", "z-ow", "z-nh"];
/** Every zone's forecast multiplies today's PM by these factors, hour by hour from now. */
const withFactors = (factors: number[]) => ZONE_IDS.map((id) => zone(id, 200, "measured", factors));

describe("planTrip: Lajpat Nagar → Connaught Place, Very Poor morning", () => {
  it("auto: the air, the mask and the metro, with stations and reasons", () => {
    const a = plan();
    expect(a.headline).toBe("Very Poor on your trip");
    expect(a.air.basis).toBe("now");
    expect(a.air.worst?.category).toBe("Very Poor");
    expect(a.air.average!.aqi).toBeLessThanOrEqual(a.air.worst!.aqi);
    expect(kinds(a)).toEqual(["mask", "enclosed"]);
    expect(a.actions[1].text).toBe("Take the metro instead: Lajpat Nagar and Rajiv Chowk are within 1 km of each end");
    expect(a.evidence.level).toBe("high");
    expect(a.evidence.stationCount).toBe(4);
    expect(a.evidence.text).toBe("4 stations on your route, read 30 min ago");
    expect(a.trip.openMinutes).toBe(a.trip.minutes);
    expect(a.trip.route).toBe("straight-line");
    expect(a.samples.length).toBeGreaterThan(15);
    expect(a.samples.every((s) => s.evidence === "high" && s.aqi !== null)).toBe(true);
    expect(a.fog).toMatchObject({ level: "clear", basis: "forecast" });
    expect(a.reasons.some((r) => /never changes the AQI/.test(r))).toBe(true);
    expect(a.sources.some((s) => /OpenStreetMap/.test(s.attribution))).toBe(true);
  });

  it("metro: a mask only for the walks to and from the stations", () => {
    const a = plan({ mode: "metro" });
    expect(kinds(a)).toEqual(["mask"]);
    expect(a.actions[0].text).toMatch(/^Mask on \(N95\) for the \d+-min walk to and from the metro$/);
    expect(a.trip.legs.map((l) => l.mode)).toEqual(["walk", "metro", "walk"]);
    expect(a.trip.openMinutes).toBeLessThan(a.trip.minutes);
    expect(a.trip.openMinutes).toBeGreaterThan(0);
  });

  it("no mask for a fully enclosed trip", () => {
    for (const mode of ["car", "bus"] as const) {
      const a = plan({ mode });
      expect(a.trip.openMinutes).toBe(0);
      expect(kinds(a)).not.toContain("mask");
      expect(kinds(a)).not.toContain("enclosed");
    }
  });

  it("no mode switch without a metro station near both ends", () => {
    const awayFromMetro = { lat: 28.567, lon: 77.26 };
    const a = plan({ from: awayFromMetro });
    expect(kinds(a)).toEqual(["mask"]);
    expect(a.reasons).toContain("No metro suggestion: there is no station within 1 km of both ends.");
  });

  it("never more than two actions", () => {
    const a = plan({ snapshot: snapshot({ zones: withFactors([1, 0.3, 0.3, 0.3]) }) });
    expect(a.actions).toHaveLength(2);
  });
});

describe("planTrip: evidence", () => {
  it("stale data never produces advice", () => {
    const stale = snapshot({ stations: Object.values(ROUTE_STATIONS).map((s) => ({ ...s(), observedAt: new Date(NOW.getTime() - 4 * 3600_000).toISOString() })) });
    const a = plan({ snapshot: stale });
    expect(a.headline).toBe("No reliable reading");
    expect(a.actions).toEqual([]);
    expect(a.air.worst).toBeNull();
    expect(a.evidence.level).toBe("low");
  });

  it("no nearby fresh station: 'No reliable reading', no advice, the model estimate only in the reasons", () => {
    const far = snapshot({ stations: [station("Anand Vihar", 28.6469, 77.3159, 300)], zones: ZONE_IDS.map((id) => zone(id, 220, "modelled")) });
    const a = plan({ snapshot: far });
    expect(a.headline).toBe("No reliable reading");
    expect(a.actions).toEqual([]);
    expect(a.evidence.level).toBe("low");
    expect(a.air.estimate).toMatchObject({ basis: "model" });
    expect(a.reasons.some((r) => /^Model estimate only/.test(r))).toBe(true);
    expect(a.reasons.some((r) => /^No advice/.test(r))).toBe(true);
  });

  it("a route with one Unavailable point is Unavailable for advice", () => {
    // Only a station at the Lajpat Nagar end, and no zone values: the Connaught Place end has nothing.
    const a = plan({ snapshot: snapshot({ stations: [ROUTE_STATIONS.lajpat()], zones: [] }) });
    expect(a.samples[0].evidence).toBe("high");
    expect(a.samples[a.samples.length - 1].evidence).toBe("unavailable");
    expect(a.evidence.level).toBe("unavailable");
    expect(a.headline).toBe("No reliable reading");
    expect(a.actions).toEqual([]);
  });

  it("no data at all: Unavailable, says so, no advice", () => {
    const a = plan({ snapshot: null });
    expect(a.evidence).toMatchObject({ level: "unavailable", text: "Live air data is unavailable right now", stationCount: 0 });
    expect(a.actions).toEqual([]);
    expect(a.fog.level).toBe("unknown");
  });

  it("the card's evidence level is the weakest on the route", () => {
    // Fresh at the Lajpat Nagar end (High), two-hour-old readings elsewhere (Medium).
    const mixed = snapshot({
      stations: [ROUTE_STATIONS.lajpat(), ...[ROUTE_STATIONS.lodhi, ROUTE_STATIONS.indiaGate, ROUTE_STATIONS.cp].map((s) => ({ ...s(), observedAt: new Date(NOW.getTime() - 120 * 60_000).toISOString() }))],
    });
    const a = plan({ snapshot: mixed });
    expect(a.samples[0].evidence).toBe("high");
    expect(a.evidence.level).toBe("medium");
    expect(a.evidence.text).toBe("4 stations on your route, read 2 h ago");
    expect(kinds(a)).toEqual(["mask", "enclosed"]);
  });
});

describe("planTrip: fog", () => {
  it("fog never changes an AQI value or the air advice", () => {
    const clear = plan({ snapshot: snapshot({ fog: fog(Array(25).fill(9000)) }) });
    const dense = plan({ snapshot: snapshot({ fog: fog([80, 90, 120, 300, 2000, ...Array(20).fill(9000)]) }) });
    expect(dense.fog.level).toBe("dense");
    expect(dense.fog.text).toMatch(/^Dense fog until \d+(:\d\d)? (am|pm): take care crossing; buses may be slow$/);
    expect(clear.fog.level).toBe("clear");
    expect(dense.air).toEqual(clear.air);
    expect(dense.samples).toEqual(clear.samples);
    expect(dense.actions).toEqual(clear.actions);
    expect(dense.headline).toBe(clear.headline);
  });

  it("fog is still shown when the air has no reliable reading", () => {
    const a = plan({ snapshot: snapshot({ stations: [], fog: fog(Array(25).fill(150)) }) });
    expect(a.headline).toBe("No reliable reading");
    expect(a.fog.level).toBe("dense");
  });
});

describe("planTrip: time", () => {
  it("suggests leaving later when the forecast is a level better", () => {
    const a = plan({ mode: "car", snapshot: snapshot({ zones: withFactors([1, 1, 0.4, 0.4, 0.4]) }) });
    expect(kinds(a)).toEqual(["leave-later"]);
    expect(a.actions[0].text).toMatch(/^Leave at \d+(:\d\d)? (am|pm)\? Air (one|two|\d+) levels? better \(forecast\)$/);
  });

  it("no 'leave later' from a forecast older than 12 h", () => {
    const old = snapshot({ zones: withFactors([1, 1, 0.4, 0.4, 0.4]), generatedAt: new Date(NOW.getTime() - 13 * 3600_000).toISOString() });
    const a = plan({ mode: "car", snapshot: old });
    expect(kinds(a)).toEqual([]);
    expect(a.reasons).toContain("No timing advice: the forecast is more than 12 h old or missing.");
  });

  it("a leave time in the past is answered for now, and says so", () => {
    const a = plan({ leaveAt: new Date(NOW.getTime() - 2 * 3600_000) });
    expect(a.trip.leaveAdjusted).toBe(true);
    expect(a.trip.leaveAt).toBe(NOW.toISOString());
    expect(a.air.basis).toBe("now");
    expect(a.reasons).toContain("Your leave time has passed, so this is for leaving now.");
    expect(a.headline).toBe(plan().headline);
  });

  it("a leave time hours ahead uses the forecast and is labelled as one", () => {
    const a = plan({ leaveAt: new Date(NOW.getTime() + 3 * 3600_000), snapshot: snapshot({ zones: withFactors([1, 1, 1, 0.5, 0.5, 0.5, 0.5]) }) });
    expect(a.air.basis).toBe("forecast");
    expect(a.air.forecastFor).toBe(new Date(NOW.getTime() + 3 * 3600_000).toISOString());
    expect(a.headline).toBe("Poor on your trip (forecast for 11 am)");
    expect(a.air.worst!.aqi).toBeLessThan(plan().air.worst!.aqi);
  });

  it("a leave time beyond the forecast has no reliable reading", () => {
    const a = plan({ leaveAt: new Date(NOW.getTime() + 23 * 3600_000), snapshot: snapshot({ zones: withFactors([1, 1, 1]) }) });
    expect(a.headline).toBe("No reliable reading");
    expect(a.actions).toEqual([]);
  });
});

describe("planTrip: edge cases", () => {
  it("a zero-length trip: the air where you are, no mask, no division by zero", () => {
    const a = plan({ from: CP, to: CP });
    expect(a.trip).toMatchObject({ distanceKm: 0, minutes: 0, openMinutes: 0 });
    expect(a.samples).toHaveLength(1);
    expect(a.air.worst).not.toBeNull();
    expect(a.air.average!.aqi).toBe(a.air.worst!.aqi);
    expect(kinds(a)).not.toContain("mask");
    expect(a.reasons).toContain("From and To are the same place.");
  });

  it("metro between ends that share a station is a walk, and says so", () => {
    const a = plan({ from: CP, to: { lat: 28.633, lon: 77.22 }, mode: "metro" });
    expect(a.trip.legs.map((l) => l.mode)).toEqual(["walk"]);
    expect(a.reasons.some((r) => /trip is a walk/.test(r))).toBe(true);
  });

  it("a road route from Amazon Location is used for road modes", () => {
    const road = { provider: "amazon-location" as const, path: [LAJPAT, { lat: 28.6, lon: 77.235 }, CP], distanceKm: 9.6, minutes: 34 };
    const a = plan({ road });
    expect(a.trip).toMatchObject({ route: "amazon-location", distanceKm: 9.6, minutes: 34 });
    expect(a.sources.some((s) => /Amazon Location/.test(s.label))).toBe(true);
  });
});

describe("planTrip: school", () => {
  it("answers outdoor PE from the worst school-hours air at the school", () => {
    const a = plan({ purpose: "school" });
    expect(a.school).toMatchObject({ activity: "all-indoors", text: "Outdoor PE today: move indoors", hoursIst: { start: 8, end: 14 } });
    expect(a.school!.note).toMatch(/GRAP/);
  });

  it("follows the school-hours forecast before school starts", () => {
    const early = new Date("2026-12-19T01:00:00Z"); // 06:30 IST
    const s = snapshot({
      generatedAt: early.toISOString(),
      zones: withFactors(Array(25).fill(0.35)),
      stations: Object.values(ROUTE_STATIONS).map((st) => ({ ...st(), observedAt: "2026-12-19T00:30:00Z" })),
    });
    const a = plan({ purpose: "school", now: early, snapshot: s });
    expect(a.school!.activity).toBe("ok-limit-asthma");
    expect(a.school!.aqi).toBeGreaterThan(100);
    expect(a.school!.aqi).toBeLessThanOrEqual(200);
  });

  it("no reliable reading at the school: no PE answer", () => {
    const a = plan({ purpose: "school", snapshot: snapshot({ stations: [] }) });
    expect(a.school).toMatchObject({ activity: null, aqi: null, text: "Outdoor PE today: no reliable reading" });
  });

  it("is absent for other trips", () => {
    expect(plan().school).toBeNull();
  });
});

describe("planTrip: words", () => {
  it("nothing in an answer says safe, healthy or clean air", () => {
    const answers = [plan(), plan({ mode: "metro" }), plan({ snapshot: null }), plan({ purpose: "school" }), plan({ snapshot: snapshot({ fog: fog(Array(25).fill(100)) }) })];
    for (const a of answers) expect(JSON.stringify(a)).not.toMatch(/\bsafe|\bhealthy|clean air/i);
  });
});

describe("planTrip: what the map draws", () => {
  it("gives PM2.5 at every point and where each station is", () => {
    const a = plan();
    expect(a.samples.every((s) => typeof s.pm25 === "number")).toBe(true);
    for (const s of a.stations) {
      expect(s.lat).toBeGreaterThan(28.4);
      expect(s.lon).toBeGreaterThan(76.8);
    }
  });

  it("a timeline from now to the end of the day in India, hour by hour, labelled forecast after now", () => {
    const a = plan();
    const t = a.timeline;
    expect(t[0]).toMatchObject({ time: NOW.toISOString(), basis: "now" });
    expect(t[0].samples.map((s) => s.aqi)).toEqual(a.samples.map((s) => s.aqi));
    // 08:00 IST: whole forecast hours 03:00Z … 18:00Z (23:30 IST) follow.
    expect(t.slice(1).map((h) => h.time)).toEqual(Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2026, 11, 19, 3 + i)).toISOString()));
    expect(t.slice(1).every((h) => h.basis === "forecast")).toBe(true);
    expect(t.every((h) => h.samples.length === a.samples.length)).toBe(true);
  });

  it("follows the forecast: air and haze change by hour", () => {
    const a = plan({ snapshot: snapshot({ zones: withFactors([1, 1, 0.4, 0.4, 2, 2, 2]) }) });
    const [now, , better, , worse] = a.timeline;
    expect(better.worst!.aqi).toBeLessThan(now.worst!.aqi);
    expect(worse.worst!.aqi).toBeGreaterThan(now.worst!.aqi);
    expect(better.pm25!).toBeLessThan(now.pm25!);
    expect(now.pm25!).toBeGreaterThan(150);
  });

  it("gives the city-wide visibility forecast for each hour, and fog never changes the air", () => {
    const foggy = plan({ snapshot: snapshot({ fog: fog([80, 150, 400, 900, 5000, ...Array(20).fill(8000)]) }) });
    const clear = plan();
    expect(foggy.timeline.slice(0, 5).map((h) => h.visibilityM)).toEqual([80, 150, 400, 900, 5000]);
    expect(foggy.timeline.slice(0, 5).map((h) => h.fogLevel)).toEqual(["dense", "dense", "fog", "clear", "clear"]);
    expect(foggy.timeline.map((h) => h.samples)).toEqual(clear.timeline.map((h) => h.samples));
  });

  it("no forecast (or a stale one): later hours have no reading, never good air", () => {
    const old = snapshot({ generatedAt: new Date(NOW.getTime() - 13 * 3600_000).toISOString() });
    const a = plan({ snapshot: old });
    expect(a.timeline[0].worst).not.toBeNull();
    for (const h of a.timeline.slice(1)) {
      expect(h.worst).toBeNull();
      expect(h.pm25).toBeNull();
      expect(h.samples.every((s) => s.aqi === null)).toBe(true);
    }
  });

  it("near midnight there are still a few hours to compare", () => {
    const late = new Date("2026-12-19T18:00:00Z"); // 23:30 IST
    const s = snapshot({ generatedAt: late.toISOString(), stations: Object.values(ROUTE_STATIONS).map((st) => ({ ...st(), observedAt: "2026-12-19T17:40:00Z" })) });
    expect(plan({ now: late, snapshot: s }).timeline.length).toBeGreaterThanOrEqual(4);
  });
});

it("preserves the air forecast snapshot time separately from request time and visibility", () => {
  const generatedAt = "2026-12-19T01:40:00Z";
  const a = plan({ snapshot: snapshot({ generatedAt }) });
  expect(a.air.forecastIssuedAt).toBe(generatedAt);
  expect(a.fog.issuedAt).toBe(NOW.toISOString());
  expect(plan({ snapshot: null }).air.forecastIssuedAt).toBeNull();
});

it("labels tomorrow's school hours after the end of school today", () => {
  const a = plan({ now: new Date("2026-12-19T12:00:00Z"), purpose: "school", snapshot: null });
  expect(a.school?.text).toMatch(/tomorrow/);
});
