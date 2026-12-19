/** The cold on one trip: the districts at both ends, over the trip's own hours. */
import type { GeoPoint } from "../../types/api";
import type { ColdForecast } from "../../types/live";
import { COLD_TEXT } from "./copy";
import { districtAt } from "./districts";
import { coldLevel, freshCold, layersAdvice, type ColdLevel } from "./level";

export interface TripCold {
  feelsLikeMinC: number | null;
  feelsLikeMaxC: number | null;
  /** Minutes in the open while layers are advised. */
  coldMinutes: number;
  layers: boolean;
  level: ColdLevel;
  /** English; the winter screens show both languages from /winter. */
  text: string;
  basis: "forecast";
  source: "Open-Meteo";
  issuedAt: string;
}

export function tripCold(forecast: ColdForecast | null | undefined, from: GeoPoint, to: GeoPoint, leave: Date, minutes: number, openMinutes: number, now: Date = leave): TripCold | null {
  const cold = freshCold(forecast, now);
  if (!cold) return null;
  const ids = new Set([districtAt(from).id, districtAt(to).id]);
  const points = cold.points.filter((p) => ids.has(p.id));
  const start = leave.getTime();
  const end = start + minutes * 60_000;
  const feels: number[] = [];
  for (const p of points) {
    p.hourly.forEach((h, i) => {
      const t = Date.parse(h.time);
      const next = i + 1 < p.hourly.length ? Date.parse(p.hourly[i + 1].time) : Infinity;
      if (t < Math.max(end, start + 1) && next > start && h.feelsLikeC !== null) feels.push(h.feelsLikeC);
    });
  }
  const mins = points.map((p) => p.minTonightC).filter((v): v is number => v !== null);
  const feelsMin = feels.length ? Math.min(...feels) : null;
  const level = coldLevel(mins.length ? Math.min(...mins) : null, feelsMin);
  if (!feels.length && level === "unknown") return null;
  const layers = layersAdvice(feelsMin);
  return {
    feelsLikeMinC: feelsMin,
    feelsLikeMaxC: feels.length ? Math.max(...feels) : null,
    coldMinutes: layers ? Math.round(openMinutes) : 0,
    layers,
    level,
    text: layers ? COLD_TEXT.layers("en") : COLD_TEXT.level(level, "en"),
    basis: "forecast",
    source: "Open-Meteo",
    issuedAt: cold.issuedAt,
  };
}
