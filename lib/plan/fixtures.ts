/**
 * Hand-built Delhi snapshots: the unit-test fixtures for lib/plan, and the
 * development-only fixtures behind /api/trip?fixture=… (never in production).
 */
import { aqiFromConcentrations } from "../aqi";
import { DELHI } from "../live-data/city";
import type { FogForecast, LiveSnapshot, LiveZoneValue, StationObservation } from "../../types/live";
import { TEST_DATA_LABEL } from "./copy";
import type { MetroStation } from "./types";

/** 08:00 IST on a December morning. */
export const NOW = new Date("2026-12-19T02:30:00Z");
export const HOUR0 = new Date("2026-12-19T02:00:00Z");

export const LAJPAT = { lat: 28.567, lon: 77.243 };
export const CP = { lat: 28.632, lon: 77.219 };

const ago = (min: number, now = NOW) => new Date(now.getTime() - min * 60_000).toISOString();
export const hourIso = (h: number) => new Date(HOUR0.getTime() + h * 3600_000).toISOString();

export function station(id: string, lat: number, lon: number, pm25: number | undefined, ageMin = 30, pm10?: number): StationObservation {
  return { id: `openaq:${id}`, name: id, source: "openaq", lat, lon, ...(pm25 !== undefined ? { pm25 } : {}), ...(pm10 !== undefined ? { pm10 } : {}), observedAt: ago(ageMin) };
}

/** A zone value whose forecast multiplies its PM2.5 by `factors[h]` at hour h (from the current hour). */
export function zone(zoneId: string, pm25: number, kind: LiveZoneValue["kind"] = "measured", factors: number[] = Array(25).fill(1)): LiveZoneValue {
  const pm10 = pm25 * 1.7;
  return {
    zoneId,
    kind,
    aqi: aqiFromConcentrations(pm25, pm10),
    pm25,
    pm10,
    dominant: "PM2.5",
    observedAt: ago(30),
    stations: [],
    forecast: factors.map((f, h) => ({ time: hourIso(h), pm25: pm25 * f, aqi: aqiFromConcentrations(pm25 * f, pm10 * f) })),
  };
}

export function fog(visibility: (number | null)[], issuedAt = NOW): FogForecast {
  return {
    kind: "forecast",
    source: "open-meteo",
    label: "Open-Meteo weather model forecast (visibility, humidity, weather code)",
    issuedAt: issuedAt.toISOString(),
    at: { lat: 28.6315, lon: 77.2167 },
    hourly: visibility.map((v, h) => ({ time: hourIso(h), visibilityM: v, humidity: 90, weatherCode: v !== null && v < 1000 ? 45 : 0 })),
  };
}

/** Stations along Lajpat Nagar → Connaught Place, all read 30 min ago. */
export const ROUTE_STATIONS = {
  lajpat: () => station("Sri Aurobindo Marg", 28.567, 77.236, 200),
  lodhi: () => station("Lodhi Road", 28.5918, 77.2273, 230),
  indiaGate: () => station("Major Dhyan Chand Stadium", 28.6116, 77.2373, 210),
  cp: () => station("Janpath", 28.628, 77.215, 240),
};

export function snapshot(overrides: Partial<LiveSnapshot> = {}): LiveSnapshot {
  const zones = ["z-cp", "z-ig", "z-lg", "z-hk", "z-np", "z-ndls", "z-cc", "z-rf", "z-kg", "z-yb", "z-ln", "z-an", "z-mv", "z-qm", "z-mp", "z-ow", "z-nh"].map((id) => zone(id, 200));
  return {
    version: 1,
    city: "delhi",
    generatedAt: NOW.toISOString(),
    pipeline: "local",
    sources: [
      { id: "openaq", label: "CPCB / DPCC reference stations via OpenAQ", attribution: "OpenAQ (CC BY 4.0); data originally from CPCB / DPCC", url: "https://openaq.org", ok: true, count: 4 },
      { id: "open-meteo", label: "CAMS air-quality model & weather via Open-Meteo", attribution: "CAMS ENSEMBLE data provider; Open-Meteo.com (CC BY 4.0)", url: "https://open-meteo.com", ok: true, count: 17 },
    ],
    stations: Object.values(ROUTE_STATIONS).map((s) => s()),
    zones,
    weather: null,
    measuredZones: zones.length,
    fog: fog(Array(25).fill(8000)),
    ...overrides,
  };
}

export const METRO: MetroStation[] = [
  { name: "Lajpat Nagar", lat: 28.5707, lon: 77.2365 },
  { name: "Rajiv Chowk", lat: 28.6329, lon: 77.2198 },
  { name: "Jangpura", lat: 28.5843, lon: 77.2386 },
  { name: "Okhla Vihar", lat: 28.5600, lon: 77.2900 },
];

// ---------------------------------------------------------------- Development fixtures (/api/trip?fixture=…)

/**
 * Snapshots for seeing the map at air the live feed may not have today:
 * development only (lib/plan/dev-fixture.ts), and always labelled as test
 * data. The stations are real public monitoring sites in and around the pilot
 * area; their readings are made up. Stamped relative to the time they are
 * asked for, so they are always fresh.
 */
export const DEV_FIXTURES = ["clean", "poor", "very-poor", "very-poor-fog"] as const;
export type DevFixture = (typeof DEV_FIXTURES)[number];

/** PM2.5 now, µg/m³: about AQI 50, 200 and 400 on the CPCB scale. */
const FIXTURE_PM25: Readonly<Record<DevFixture, number>> = { clean: 30, poor: 88, "very-poor": 245, "very-poor-fog": 245 };

const FIXTURE_SITES: readonly [string, number, number][] = [
  ["ITO, New Delhi - CPCB", 28.6286, 77.2411],
  ["Mandir Marg, New Delhi - DPCC", 28.6364, 77.2011],
  ["Major Dhyan Chand National Stadium, Delhi - DPCC", 28.6113, 77.2377],
  ["Talkatora Garden, Delhi - DPCC", 28.6218, 77.1945],
  ["Commonwealth Sports Complex, Delhi - DPCC", 28.6158, 77.272],
  ["Chandni Chowk, Delhi - IITM", 28.6568, 77.2272],
  ["New Delhi", 28.6358, 77.2245],
  ["Lodhi Road, New Delhi - IMD", 28.5918, 77.2273],
  ["Jawaharlal Nehru Stadium, Delhi - DPCC", 28.5803, 77.2338],
  ["Pusa, Delhi - DPCC", 28.6396, 77.1463],
  ["R K Puram, Delhi - DPCC", 28.5633, 77.1869],
  ["Sirifort, Delhi - CPCB", 28.5504, 77.2159],
  ["Nehru Nagar, Delhi - DPCC", 28.5679, 77.2505],
  ["Patparganj, Delhi - DPCC", 28.6237, 77.2872],
  ["North Campus, DU, Delhi - IMD", 28.6574, 77.1585],
  ["Shadipur, Delhi - CPCB", 28.6515, 77.1473],
];

/** A Delhi winter day, by India hour: worst overnight and at the morning rush, cleanest mid-afternoon. */
const DAILY_SHAPE = [1.05, 1.08, 1.1, 1.1, 1.08, 1.05, 1.05, 1.08, 1.1, 1.05, 0.95, 0.85, 0.75, 0.68, 0.65, 0.66, 0.72, 0.82, 0.95, 1.05, 1.12, 1.15, 1.12, 1.08];
const istHourOf = (t: number) => new Date(t + 5.5 * 3600_000).getUTCHours();

export function fixtureSnapshot(name: DevFixture, now: Date): LiveSnapshot {
  const base = FIXTURE_PM25[name];
  const t0 = now.getTime();
  const hour0 = Math.floor(t0 / 3600_000) * 3600_000;
  const shape = (t: number) => DAILY_SHAPE[istHourOf(t)] / DAILY_SHAPE[istHourOf(t0)];
  const stations: StationObservation[] = FIXTURE_SITES.map(([n, lat, lon], i) => ({
    id: `fixture:${i}`,
    name: n,
    source: "openaq",
    lat,
    lon,
    // ±8 %, the same every time.
    pm25: Math.round(base * (0.92 + ((i * 37) % 17) / 100) * 10) / 10,
    observedAt: new Date(t0 - 20 * 60_000).toISOString(),
  }));
  const zones: LiveZoneValue[] = Object.keys(DELHI.zones).map((zoneId) => {
    const pm10 = base * 1.7;
    return {
      zoneId,
      kind: "measured",
      aqi: aqiFromConcentrations(base, pm10),
      pm25: base,
      pm10,
      dominant: "PM2.5",
      observedAt: new Date(t0 - 20 * 60_000).toISOString(),
      stations: [],
      forecast: Array.from({ length: 25 }, (_, h) => {
        const t = hour0 + h * 3600_000;
        const f = shape(t);
        return { time: new Date(t).toISOString(), pm25: Math.round(base * f * 10) / 10, aqi: aqiFromConcentrations(base * f, pm10 * f) };
      }),
    };
  });
  const foggy = name === "very-poor-fog";
  const visibility = (h: number) => (!foggy ? 8000 : h < 4 ? 100 : h === 4 ? 400 : h === 5 ? 1200 : 6000);
  return {
    version: 1,
    city: "delhi",
    generatedAt: now.toISOString(),
    pipeline: "local",
    sources: [{ id: "openaq", label: `${TEST_DATA_LABEL} (fixture "${name}")`, attribution: "ClearAir development fixture; station sites from CPCB / DPCC", url: "", ok: true, count: stations.length }],
    stations,
    zones,
    weather: null,
    measuredZones: zones.length,
    fog: {
      kind: "forecast",
      source: "open-meteo",
      label: `${TEST_DATA_LABEL}: visibility`,
      issuedAt: now.toISOString(),
      at: { lat: 28.6315, lon: 77.2167 },
      hourly: Array.from({ length: 25 }, (_, h) => ({ time: new Date(hour0 + h * 3600_000).toISOString(), visibilityM: visibility(h), humidity: foggy && h < 4 ? 98 : 60, weatherCode: foggy && h < 4 ? 45 : 0 })),
    },
  };
}
