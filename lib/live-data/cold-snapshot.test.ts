import { describe, expect, it } from "vitest";
import cold from "./sources/fixtures/cold.json";
import { buildLiveSnapshot } from "./snapshot";
import { MUMBAI } from "./city";
import { DISTRICTS } from "../cold/districts";

const NOW = new Date("2026-12-19T03:00:00Z");
const AT = { lat: 28.613, lon: 77.229 };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const camsPoint = {
  current: { time: "2026-12-19T03:00", pm2_5: 180, pm10: 300 },
  hourly: { time: ["2026-12-19T03:00", "2026-12-19T04:00"], pm2_5: [180, 190], pm10: [300, 310] },
};
const weather = { current: { time: "2026-12-19T03:00", temperature_2m: 10, wind_speed_10m: 1, wind_direction_10m: 290 } };

function fetchWith(coldStatus: number) {
  const urls: string[] = [];
  const fn = (async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    if (url.startsWith("https://air-quality-api.open-meteo.com")) {
      const n = new URL(url).searchParams.get("latitude")!.split(",").length;
      return json(Array.from({ length: n }, () => camsPoint));
    }
    if (url.includes("apparent_temperature")) return coldStatus === 200 ? json(DISTRICTS.map(() => cold[0])) : json({}, coldStatus);
    if (url.startsWith("https://api.open-meteo.com")) return json(weather);
    return json({}, 404);
  }) as typeof fetch;
  return { fn, urls };
}

describe("snapshot cold field", () => {
  it("forecasts the cold at every Delhi district centre, never at a person", async () => {
    const { fn, urls } = fetchWith(200);
    const snap = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn: fn, now: NOW, zones: [{ id: "z-cp", geo: AT }] });
    expect(snap.cold?.points.map((p) => p.id)).toEqual(DISTRICTS.map((d) => d.id));
    const coldUrl = new URL(urls.find((u) => u.includes("apparent_temperature"))!);
    expect(coldUrl.searchParams.get("latitude")!.split(",")).toHaveLength(DISTRICTS.length);
  });

  it("keeps the snapshot when the cold forecast fails, and cold never changes AQI", async () => {
    const zones = [{ id: "z-cp", geo: AT }];
    const ok = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn: fetchWith(200).fn, now: NOW, zones });
    const failed = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn: fetchWith(500).fn, now: NOW, zones });
    expect(failed.cold).toBeNull();
    expect(failed.zones).toEqual(ok.zones);
  });

  it("asks for cold only in Delhi", async () => {
    const { fn, urls } = fetchWith(200);
    const snap = await buildLiveSnapshot({ keys: {}, pipeline: "local", fetchFn: fn, now: NOW, city: MUMBAI, zones: [{ id: "z", geo: { lat: 19.07, lon: 72.87 } }] });
    expect(snap.cold).toBeUndefined();
    expect(urls.some((u) => u.includes("apparent_temperature"))).toBe(false);
  });
});
