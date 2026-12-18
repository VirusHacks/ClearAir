import { describe, expect, it } from "vitest";
import { buildLiveSnapshot } from "./snapshot";
import { fetchWeatherAndFog, parseFogForecast } from "./sources/open-meteo";
import type { LiveSnapshot } from "../../types/live";

const NOW = new Date("2026-12-19T01:30:00Z"); // 07:00 IST
const AT = { lat: 28.6315, lon: 77.2167 };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const weatherBody = {
  current: { time: "2026-12-19T01:30", temperature_2m: 9.2, wind_speed_10m: 0.8, wind_direction_10m: 290, relative_humidity_2m: 96 },
  hourly: {
    time: ["2026-12-18T23:00", "2026-12-19T00:00", "2026-12-19T01:00", "2026-12-19T02:00", "2026-12-19T03:00", "2026-12-19T04:00"],
    visibility: [900, 400, 150, null, 350, 4200],
    relative_humidity_2m: [92, 95, 98, 97, 90, 70],
    weather_code: [3, 45, 45, 45, 45, 2],
  },
};

describe("parseFogForecast", () => {
  it("keeps hourly visibility, humidity and weather code from the current hour on, labelled as a model forecast", () => {
    const fog = parseFogForecast(weatherBody, AT, NOW)!;
    expect(fog.kind).toBe("forecast");
    expect(fog.source).toBe("open-meteo");
    expect(fog.label).toMatch(/forecast/i);
    expect(fog.issuedAt).toBe(NOW.toISOString());
    expect(fog.at).toEqual(AT);
    // Same window as the PM series: hours starting more than an hour before now are dropped.
    expect(fog.hourly.map((h) => h.time)).toEqual([
      "2026-12-19T01:00:00.000Z",
      "2026-12-19T02:00:00.000Z",
      "2026-12-19T03:00:00.000Z",
      "2026-12-19T04:00:00.000Z",
    ]);
    expect(fog.hourly[0]).toEqual({ time: "2026-12-19T01:00:00.000Z", visibilityM: 150, humidity: 98, weatherCode: 45 });
  });

  it("keeps a missing visibility as null, never as clear", () => {
    const fog = parseFogForecast(weatherBody, AT, NOW)!;
    expect(fog.hourly.find((h) => h.time === "2026-12-19T02:00:00.000Z")!.visibilityM).toBeNull();
  });

  it("caps the series at 25 hours", () => {
    const times = Array.from({ length: 48 }, (_, i) => new Date(NOW.getTime() + i * 3600_000).toISOString().slice(0, 16));
    const body = { hourly: { time: times, visibility: times.map(() => 5000), relative_humidity_2m: times.map(() => 50), weather_code: times.map(() => 0) } };
    expect(parseFogForecast(body, AT, NOW)!.hourly).toHaveLength(25);
  });

  it("returns null when the response has no hourly block", () => {
    expect(parseFogForecast({ current: weatherBody.current }, AT, NOW)).toBeNull();
  });
});

describe("fetchWeatherAndFog", () => {
  it("asks the weather forecast API (not the air-quality API) for hourly visibility, humidity and weather code", async () => {
    const urls: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      urls.push(String(input));
      return json(weatherBody);
    }) as typeof fetch;
    const { weather, fog } = await fetchWeatherAndFog(AT, fetchFn, NOW);
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]);
    expect(url.origin).toBe("https://api.open-meteo.com");
    expect(url.searchParams.get("hourly")).toBe("visibility,relative_humidity_2m,weather_code");
    expect(weather.temperature).toBe(9.2);
    expect(fog!.hourly.length).toBeGreaterThan(0);
  });

  it("still returns the weather when the hourly block is missing", async () => {
    const fetchFn = (async () => json({ current: weatherBody.current })) as typeof fetch;
    const { weather, fog } = await fetchWeatherAndFog(AT, fetchFn, NOW);
    expect(weather.windFrom).toBe(290);
    expect(fog).toBeNull();
  });
});

describe("snapshot fog field", () => {
  const camsPoint = {
    current: { time: "2026-12-19T01:00", pm2_5: 180, pm10: 300 },
    hourly: { time: ["2026-12-19T01:00", "2026-12-19T02:00"], pm2_5: [180, 190], pm10: [300, 310] },
  };
  const fetchFn = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith("https://air-quality-api.open-meteo.com")) return json([camsPoint]);
    if (url.startsWith("https://api.open-meteo.com")) return json(weatherBody);
    return json({}, 404);
  }) as typeof fetch;

  it("carries the fog forecast into the snapshot", async () => {
    const snap = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn, now: NOW, zones: [{ id: "z-cp", geo: AT }] });
    expect(snap.fog?.kind).toBe("forecast");
    expect(snap.fog?.hourly.some((h) => h.visibilityM === 150)).toBe(true);
  });

  it("fog never changes an AQI value", async () => {
    const clear = { ...weatherBody, hourly: { ...weatherBody.hourly, visibility: weatherBody.hourly.visibility.map(() => 20_000), weather_code: weatherBody.hourly.weather_code.map(() => 0) } };
    const clearFetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://air-quality-api.open-meteo.com")) return json([camsPoint]);
      if (url.startsWith("https://api.open-meteo.com")) return json(clear);
      return json({}, 404);
    }) as typeof fetch;
    const zones = [{ id: "z-cp", geo: AT }];
    const foggy = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn, now: NOW, zones });
    const notFoggy = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn: clearFetch, now: NOW, zones });
    expect(foggy.zones).toEqual(notFoggy.zones);
  });

  it("older snapshots without the field still type-check and read as 'no fog data', not 'no fog'", () => {
    const old: LiveSnapshot = { version: 1, city: "delhi", generatedAt: NOW.toISOString(), pipeline: "aws", sources: [], stations: [], zones: [], weather: null, measuredZones: 0 };
    expect(old.fog).toBeUndefined();
  });
});
