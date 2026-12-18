/**
 * Fog safety from the visibility forecast. Always separate from the air:
 * nothing here reads or changes an AQI value. A missing or old forecast is
 * "unknown", never "clear".
 */
import type { FogForecast } from "../../types/live";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M, FORECAST_MAX_AGE_H } from "./config";
import type { FogSafety } from "./types";

const HOUR = 3600_000;

export type FogResult = Omit<FogSafety, "text">;

export function fogLevelFor(visibilityM: number): "clear" | "fog" | "dense" {
  if (visibilityM < DENSE_FOG_VISIBILITY_M) return "dense";
  if (visibilityM < FOG_VISIBILITY_M) return "fog";
  return "clear";
}

/** Fog over the trip window [start, end], from the forecast hours it overlaps. */
export function fogOnTrip(fog: FogForecast | null | undefined, start: Date, end: Date, now: Date): FogResult {
  const unknown: FogResult = { level: "unknown", minVisibilityM: null, until: null, basis: "forecast", source: fog?.source ?? null, issuedAt: fog?.issuedAt ?? null };
  if (!fog) return unknown;
  const age = now.getTime() - Date.parse(fog.issuedAt);
  if (!Number.isFinite(age) || age > FORECAST_MAX_AGE_H * HOUR) return unknown;

  const s = start.getTime();
  const e = Math.max(end.getTime(), s);
  const hours = fog.hourly.map((h) => ({ ...h, t: Date.parse(h.time) })).sort((a, b) => a.t - b.t);
  const inWindow = hours.filter((h) => (e > s ? h.t < e && h.t + HOUR > s : h.t <= s && h.t + HOUR > s));
  if (inWindow.length === 0) return unknown;

  const known = inWindow.map((h) => h.visibilityM).filter((v): v is number => v !== null);
  if (known.length === 0) return unknown;
  const min = Math.min(...known);
  const level = fogLevelFor(min);
  // A gap in the forecast cannot be called clear.
  if (level === "clear" && known.length < inWindow.length) return { ...unknown, minVisibilityM: min };
  if (level === "clear") return { ...unknown, level, minVisibilityM: min };

  // The fog lifts when visibility first rises back above this level's limit.
  const limit = level === "dense" ? DENSE_FOG_VISIBILITY_M : FOG_VISIBILITY_M;
  const first = hours.findIndex((h) => h.t === inWindow.find((w) => w.visibilityM !== null && w.visibilityM < limit)!.t);
  let until: string | null = null;
  for (let i = first + 1; i < hours.length; i++) {
    const v = hours[i].visibilityM;
    if (v === null) break;
    if (v >= limit) {
      until = new Date(hours[i].t).toISOString();
      break;
    }
  }
  return { ...unknown, level, minVisibilityM: min, until };
}
