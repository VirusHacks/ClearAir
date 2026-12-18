/** Test fixtures for lib/plan: a hand-built Delhi snapshot. Not used by the app. */
import { aqiFromConcentrations } from "../aqi";
import type { FogForecast, LiveSnapshot, LiveZoneValue, StationObservation } from "../../types/live";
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
  cp: () => station("Mandir Marg", 28.6364, 77.2011, 240),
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
