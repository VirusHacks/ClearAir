import { expect, it } from "vitest";
import { DISTRICTS, districtAt } from "./districts";
import type { TripCold } from "./trip";
import { directions, districtPoint, forecastAge, tripSummary, winterQuery } from "./winter-ui";
import { winterCopy } from "./copy";

const issuedAt = "2026-12-19T04:00:00Z";
const now = "2026-12-19T05:05:00Z";

it("rounds the fix before sending it, includes only the fixture and rejects points outside Delhi", () => {
  const query = winterQuery({ lat: 28.60012, lon: 77.22989 }, "cold-wave");
  expect(query).toBe("/api/winter?at=28.6%2C77.23&fixture=cold-wave");
  expect(winterQuery({ lat: 0, lon: 0 })).toBeNull();
});

it("every district fallback is a usable point in the named district", () => {
  for (const d of DISTRICTS) {
    const point = districtPoint(d.id);
    expect(winterQuery(point)).not.toBeNull();
    expect(districtAt(point).id).toBe(d.id);
    expect(winterCopy("hi").districtName(d)).toMatch(/[\u0900-\u097f]/);
  }
});

it("only routes to located places, never a guessed pin or the user's fix", () => {
  expect(directions(null)).toBeNull();
  expect(directions({ lat: 0, lon: 0 })).toBeNull();
  const url = new URL(directions({ lat: 28.6, lon: 77.2 })!);
  expect(url.hostname).toBe("www.google.com");
  expect(url.searchParams.get("destination")).toBe("28.6,77.2");
  expect(url.searchParams.has("origin")).toBe(false);
});

it("drops stale forecasts and refuses missing timestamps", () => {
  expect(forecastAge(issuedAt, now)).toBe(65);
  expect(forecastAge(issuedAt, "2026-12-19T16:01:00Z")).toBeNull();
  expect(forecastAge(undefined, now)).toBeNull();
  expect(forecastAge("invalid", now)).toBeNull();
});

it("shows trip feels-like, exposed time and advice with age in each language, only while fresh", () => {
  const cold: TripCold = { feelsLikeMinC: 3, feelsLikeMaxC: 6, coldMinutes: 20, layers: true, issuedAt,
    level: "cold", text: "English only", basis: "forecast", source: "Open-Meteo" };
  expect(tripSummary(cold, now, "en")).toMatchObject({ title: expect.stringMatching(/3–6°C.*20 min/), note: expect.stringMatching(/Forecast.*Open-Meteo.*1 hr/), advice: expect.stringContaining("Wear layers") });
  expect(tripSummary(cold, now, "hi")?.advice).toContain("गर्म");
  expect(tripSummary({ ...cold, coldMinutes: 0, feelsLikeMaxC: 3 }, now, "en")?.title).toBe("Feels like 3°C");
  expect(tripSummary({ ...cold, feelsLikeMinC: null, feelsLikeMaxC: null }, now, "en")).toBeNull();
  expect(tripSummary(cold, "2026-12-20T04:00:00Z", "en")).toBeNull();
  expect(tripSummary(null, now, "hi")).toBeNull();
});

it("flags reports older than 36 hours and translates type and audience", () => {
  expect(winterCopy("en").oldReport(36)).toBeNull();
  expect(winterCopy("en").oldReport(37)).toContain("37");
  expect(winterCopy("hi").oldReport(37)).toContain("घंटे");
  expect(winterCopy("hi").audience.family).toContain("परिवार");
  expect(winterCopy("en").audience.women).toContain("Women");
});

it("says location is off without repeating the district prompt", () => {
  for (const lang of ["en", "hi"] as const) {
    const t = winterCopy(lang);
    expect(t.locationOff).toBeTruthy();
    expect(t.locationOff).not.toBe(t.orDistrict);
  }
});

it("explains a missing 3D view on this device apart from a missing district pack", () => {
  for (const lang of ["en", "hi"] as const) {
    const c = winterCopy(lang).city;
    expect(c.noDevice3d).toBeTruthy();
    expect(c.noDevice3d).not.toBe(c.no3d);
  }
});
