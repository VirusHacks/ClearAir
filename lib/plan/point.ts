/**
 * The air at one point: from fresh CPCB / DPCC stations near it, with how sure
 * that value is (docs/EXPERIENCE.md "Evidence").
 *
 * - High: a station within 2 km, read in the last 90 min.
 * - Medium: stations within 5 km, read in the last 3 h.
 * - Low: no such station. The snapshot's nearest zone value (CAMS model, or
 *   stations farther away) is kept as an estimate for "Why?" only.
 * - Unavailable: nothing at all.
 *
 * Only High and Medium values carry an AQI, so nothing else can produce advice.
 */
import { subIndex } from "../aqi";
import { distanceKm } from "../geo";
import { DELHI } from "../live-data/city";
import type { GeoPoint } from "../../types/api";
import type { LiveSnapshot, LiveZoneValue } from "../../types/live";
import { HIGH_EVIDENCE, MAX_CLOCK_SKEW_MIN, MAX_STATIONS_PER_POINT, MEDIUM_EVIDENCE, MIN_STATION_DISTANCE_KM } from "./config";
import type { PointAir, UsedStation } from "./types";

type Anchors = Readonly<Record<string, GeoPoint>>;

const round1 = (v: number) => Math.round(v * 10) / 10;

/** AQI from whichever PM sizes are known (the larger sub-index), or null. */
export function aqiOf(pm25: number | null, pm10: number | null): number | null {
  const parts = [pm25 !== null ? subIndex("PM2.5", pm25) : null, pm10 !== null ? subIndex("PM10", pm10) : null].filter((v): v is number => v !== null);
  return parts.length ? Math.max(...parts) : null;
}

function weighted(items: readonly { w: number; v: number | undefined }[]): number | null {
  let sw = 0;
  let sv = 0;
  for (const { w, v } of items) {
    if (v === undefined) continue;
    sw += w;
    sv += w * v;
  }
  return sw > 0 ? sv / sw : null;
}

function nearestZone(at: GeoPoint, zones: readonly LiveZoneValue[], anchors: Anchors, need?: (z: LiveZoneValue) => boolean): LiveZoneValue | null {
  let best: { z: LiveZoneValue; d: number } | null = null;
  for (const z of zones) {
    const geo = anchors[z.zoneId];
    if (!geo || (need && !need(z))) continue;
    const d = distanceKm(at, geo);
    if (!best || d < best.d) best = { z, d };
  }
  return best?.z ?? null;
}

export function pointAir(at: GeoPoint, snapshot: LiveSnapshot | null, now: Date, anchors: Anchors = DELHI.zones): PointAir {
  const none: PointAir = { evidence: "unavailable", aqi: null, pm25: null, pm10: null, stations: [], estimate: null };
  if (!snapshot) return none;

  const near = snapshot.stations
    .filter((s) => s.pm25 !== undefined || s.pm10 !== undefined)
    .map((s) => ({ s, d: distanceKm(at, s), age: (now.getTime() - Date.parse(s.observedAt)) / 60_000 }))
    .filter((x) => Number.isFinite(x.age) && x.age >= -MAX_CLOCK_SKEW_MIN && x.age <= MEDIUM_EVIDENCE.maxAgeMin && x.d <= MEDIUM_EVIDENCE.radiusKm)
    .sort((a, b) => a.d - b.d)
    .slice(0, MAX_STATIONS_PER_POINT)
    .map((x) => ({ ...x, w: 1 / Math.max(MIN_STATION_DISTANCE_KM, x.d) ** 2 }));

  if (near.length > 0) {
    const pm25 = weighted(near.map((x) => ({ w: x.w, v: x.s.pm25 })));
    const pm10 = weighted(near.map((x) => ({ w: x.w, v: x.s.pm10 })));
    const high = near.some((x) => x.d <= HIGH_EVIDENCE.radiusKm && x.age <= HIGH_EVIDENCE.maxAgeMin);
    const stations: UsedStation[] = near.map((x) => ({
      id: x.s.id,
      name: x.s.name,
      lat: Math.round(x.s.lat * 1e4) / 1e4,
      lon: Math.round(x.s.lon * 1e4) / 1e4,
      distanceKm: round1(x.d),
      ageMin: Math.max(0, Math.round(x.age)),
      aqi: aqiOf(x.s.pm25 ?? null, x.s.pm10 ?? null)!,
    }));
    return {
      evidence: high ? "high" : "medium",
      aqi: aqiOf(pm25, pm10),
      pm25: pm25 === null ? null : round1(pm25),
      pm10: pm10 === null ? null : round1(pm10),
      stations,
      estimate: null,
    };
  }

  const z = nearestZone(at, snapshot.zones, anchors);
  if (!z) return none;
  return { ...none, evidence: "low", estimate: { aqi: z.aqi, basis: z.kind === "modelled" ? "model" : "far-stations", observedAt: z.observedAt } };
}

/**
 * How the forecast changes the air at a point by `time`: the nearest zone's
 * forecast PM2.5 for that hour over its current PM2.5 (the zone forecast is
 * CAMS scaled to the stations, see lib/live-data/fusion.ts). Null outside the
 * forecast.
 */
export function forecastFactor(at: GeoPoint, snapshot: LiveSnapshot | null, time: Date, anchors: Anchors = DELHI.zones): number | null {
  if (!snapshot) return null;
  const z = nearestZone(at, snapshot.zones, anchors, (zone) => zone.forecast.length > 0 && zone.pm25 > 0);
  if (!z) return null;
  const hour = Math.floor(time.getTime() / 3600_000) * 3600_000;
  const f = z.forecast.find((p) => Date.parse(p.time) === hour);
  return f ? f.pm25 / z.pm25 : null;
}

/** A station-based value scaled by a forecast factor; the evidence stays that of the stations. */
export function scaleAir(air: PointAir, factor: number): PointAir {
  if (air.aqi === null) return air;
  const pm25 = air.pm25 === null ? null : round1(air.pm25 * factor);
  const pm10 = air.pm10 === null ? null : round1(air.pm10 * factor);
  return { ...air, pm25, pm10, aqi: aqiOf(pm25, pm10) };
}
