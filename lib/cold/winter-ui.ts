/** Helpers for the winter screens: requests, fallbacks, links and freshness. Pure. */
import type { GeoPoint } from "../../types/api";
import { DELHI, inBox } from "../live-data/city";
import { FORECAST_MAX_AGE_H } from "../plan/config";
import { winterCopy, type Lang } from "./copy";
import { DISTRICTS, districtAt } from "./districts";
import type { TripCold } from "./trip";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const inDelhi = (p: GeoPoint) => inBox(DELHI.bbox, p.lat, p.lon);

/** `/api/winter?at=…`, rounded to about 100 m; null outside Delhi. */
export function winterQuery(p: GeoPoint, fixture?: string | null): string | null {
  const at = { lat: r3(p.lat), lon: r3(p.lon) };
  if (!inDelhi(at)) return null;
  const q = new URLSearchParams({ at: `${at.lat},${at.lon}` });
  if (fixture) q.set("fixture", fixture);
  return `/api/winter?${q}`;
}

/** A fixed point inside the district, for people who don't share their location. */
export function districtPoint(id: string): GeoPoint {
  const d = DISTRICTS.find((x) => x.id === id) ?? DISTRICTS[0];
  const candidates: GeoPoint[] = [d.centroid];
  for (const ring of d.rings) for (const [lon, lat] of ring) for (const k of [0.3, 0.6]) {
    candidates.push({ lat: d.centroid.lat + (lat - d.centroid.lat) * k, lon: d.centroid.lon + (lon - d.centroid.lon) * k });
  }
  return candidates.map((p) => ({ lat: r3(p.lat), lon: r3(p.lon) })).find((p) => districtAt(p).id === d.id) ?? { lat: r3(d.centroid.lat), lon: r3(d.centroid.lon) };
}

/** Google Maps directions to a located place. Never includes the user's own position. */
export function directions(p: GeoPoint | null): string | null {
  if (!p || !inDelhi(p)) return null;
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", `${p.lat},${p.lon}`);
  return url.toString();
}

/** Minutes since a forecast was issued; null when unknown or older than 12 hours. */
export function forecastAge(issuedAt: string | null | undefined, now: string): number | null {
  const age = (Date.parse(now) - Date.parse(issuedAt ?? "")) / 60_000;
  if (!Number.isFinite(age) || age < -5 || age > FORECAST_MAX_AGE_H * 60) return null;
  return Math.max(0, Math.round(age));
}

/** The trip card's cold line, only while the forecast is fresh. */
export function tripSummary(cold: TripCold | null | undefined, now: string, lang: Lang) {
  if (!cold || cold.feelsLikeMinC == null) return null;
  const age = forecastAge(cold.issuedAt, now);
  if (age === null) return null;
  const t = winterCopy(lang);
  const max = cold.feelsLikeMaxC ?? cold.feelsLikeMinC;
  const feels = Math.round(max) === Math.round(cold.feelsLikeMinC) ? t.feels(cold.feelsLikeMinC) : t.feelsRange(cold.feelsLikeMinC, max);
  return {
    title: cold.coldMinutes > 0 ? `${feels} · ${t.minutesCold(cold.coldMinutes)}` : feels,
    note: t.forecastNote(age),
    advice: cold.layers ? t.layers : null,
  };
}
