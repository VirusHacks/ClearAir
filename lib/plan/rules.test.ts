import { describe, expect, it } from "vitest";
import { chooseActions, findLeaveLater, metroBothEnds } from "./actions";
import { fogOnTrip } from "./fog";
import { CP, LAJPAT, METRO, NOW, fog, hourIso } from "./fixtures";
import { schoolActivity, schoolHours } from "./school";

const at = (h: number, min = 0) => new Date(new Date(hourIso(h)).getTime() + min * 60_000);

describe("fogOnTrip", () => {
  const trip = (vis: (number | null)[], start = NOW, end = at(1, 30)) => fogOnTrip(fog(vis), start, end, NOW);

  it("clear when every hour of the trip is forecast above 500 m", () => {
    expect(trip([8000, 6000, 9000])).toMatchObject({ level: "clear", minVisibilityM: 6000, basis: "forecast", source: "open-meteo" });
  });

  it.each([
    [500, "clear"],
    [499, "fog"],
    [200, "fog"],
    [199, "dense"],
  ] as const)("visibility %i m → %s", (v, level) => {
    expect(trip([v, v]).level).toBe(level);
  });

  it("says until when the fog lifts, if that is inside the forecast", () => {
    const f = trip([150, 100, 180, 400, 3000]);
    expect(f.level).toBe("dense");
    expect(f.until).toBe(hourIso(3));
    expect(trip([400, 400, 400]).until).toBeNull();
  });

  it("only looks at the hours of the trip", () => {
    expect(trip([8000, 8000, 8000, 100], NOW, at(1, 10)).level).toBe("clear");
    expect(trip([8000, 8000, 8000, 100], at(3, 5), at(3, 40)).level).toBe("dense");
  });

  it("a missing hour never reads as clear", () => {
    expect(trip([8000, null]).level).toBe("unknown");
    // ...but a known fog hour is still fog.
    expect(trip([300, null]).level).toBe("fog");
  });

  it("unknown without a forecast, with an old forecast, or outside it", () => {
    expect(fogOnTrip(null, NOW, at(1), NOW).level).toBe("unknown");
    expect(fogOnTrip(undefined, NOW, at(1), NOW).level).toBe("unknown");
    const old = fog([100, 100], new Date(NOW.getTime() - 13 * 3600_000));
    expect(fogOnTrip(old, NOW, at(1), NOW).level).toBe("unknown");
    expect(fogOnTrip(fog([100, 100]), at(5), at(6), NOW).level).toBe("unknown");
  });

  it("a zero-length trip reads the hour it starts in", () => {
    expect(fogOnTrip(fog([150]), NOW, NOW, NOW).level).toBe("dense");
  });
});

describe("school activity", () => {
  it.each([
    [0, "ok"],
    [100, "ok"],
    [101, "ok-limit-asthma"],
    [200, "ok-limit-asthma"],
    [201, "hard-indoors"],
    [300, "hard-indoors"],
    [301, "all-indoors"],
    [480, "all-indoors"],
  ] as const)("school-hours AQI %i → %s", (aqi, activity) => {
    expect(schoolActivity(aqi)).toBe(activity);
  });

  it("school hours are 08:00–14:00 IST; the hours already over are dropped", () => {
    // NOW is 08:00 IST.
    const hours = schoolHours(NOW);
    expect(hours.map((h) => h.toISOString())).toEqual([0, 1, 2, 3, 4, 5].map((i) => new Date(NOW.getTime() + i * 3600_000).toISOString()));
    const midMorning = new Date("2026-12-19T06:00:00Z"); // 11:30 IST
    expect(schoolHours(midMorning).map((h) => h.toISOString())).toEqual(["2026-12-19T05:30:00.000Z", "2026-12-19T06:30:00.000Z", "2026-12-19T07:30:00.000Z"]);
  });

  it("after school, it is tomorrow's school hours", () => {
    const afternoon = new Date("2026-12-19T10:00:00Z"); // 15:30 IST
    const hours = schoolHours(afternoon);
    expect(hours).toHaveLength(6);
    expect(hours[0].toISOString()).toBe("2026-12-20T02:30:00.000Z");
  });
});

describe("leave later", () => {
  const later = (worst: (number | null)[]) => worst.map((w, i) => ({ hours: i + 1, at: at(i + 1), worst: w }));

  it("suggests the first of the next 3 hours that is at least one AQI category better", () => {
    // 320 Very Poor → 2 h later 280 Poor.
    expect(findLeaveLater({ nowWorst: 320, later: later([330, 280, 150]), forecastIssuedAt: NOW.toISOString(), now: NOW })).toMatchObject({ hoursLater: 2, aqi: 280, levelsBetter: 1 });
  });

  it("nothing when no hour is a whole category better", () => {
    expect(findLeaveLater({ nowWorst: 320, later: later([310, 305, null]), forecastIssuedAt: NOW.toISOString(), now: NOW })).toBeNull();
  });

  it("no 'leave later' from a forecast older than 12 h", () => {
    const old = new Date(NOW.getTime() - 12 * 3600_000 - 60_000).toISOString();
    expect(findLeaveLater({ nowWorst: 320, later: later([100, 100, 100]), forecastIssuedAt: old, now: NOW })).toBeNull();
    expect(findLeaveLater({ nowWorst: 320, later: later([100, 100, 100]), forecastIssuedAt: null, now: NOW })).toBeNull();
  });
});

describe("metroBothEnds", () => {
  it("needs a station within 1 km of each end, and two different stations", () => {
    expect(metroBothEnds(LAJPAT, CP, METRO)).toMatchObject({ from: { name: "Lajpat Nagar" }, to: { name: "Rajiv Chowk" } });
    const farFromMetro = { lat: 28.567, lon: 77.26 }; // ~2 km east of Lajpat Nagar station
    expect(metroBothEnds(farFromMetro, CP, METRO)).toBeNull();
    expect(metroBothEnds(CP, { lat: 28.633, lon: 77.22 }, METRO)).toBeNull();
  });
});

describe("chooseActions", () => {
  const ends = metroBothEnds(LAJPAT, CP, METRO);
  const leave = { hoursLater: 2, leaveAt: at(2), aqi: 280, levelsBetter: 1 };
  const base = { advice: true, worst: 320, openMinutes: 30, mode: "auto" as const, metroEnds: ends, leaveLater: leave };

  it("at most two, strongest first: mask, then enclosed mode, then leave later", () => {
    expect(chooseActions(base).map((a) => a.kind)).toEqual(["mask", "enclosed"]);
    expect(chooseActions({ ...base, metroEnds: null }).map((a) => a.kind)).toEqual(["mask", "leave-later"]);
  });

  it("no mask for a fully enclosed trip", () => {
    expect(chooseActions({ ...base, mode: "car", openMinutes: 0, worst: 450 }).map((a) => a.kind)).toEqual(["leave-later"]);
  });

  it("no mask or mode switch below Poor", () => {
    expect(chooseActions({ ...base, worst: 200 }).map((a) => a.kind)).toEqual(["leave-later"]);
  });

  it("no mode switch without a metro station near both ends, or when the mode is already enclosed", () => {
    expect(chooseActions({ ...base, metroEnds: null, leaveLater: null }).map((a) => a.kind)).toEqual(["mask"]);
    expect(chooseActions({ ...base, mode: "metro", openMinutes: 12, leaveLater: null }).map((a) => a.kind)).toEqual(["mask"]);
  });

  it("stale or missing data never produces advice", () => {
    expect(chooseActions({ ...base, advice: false })).toEqual([]);
    expect(chooseActions({ ...base, worst: null })).toEqual([]);
  });
});
