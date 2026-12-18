/**
 * The actions on the card: at most two, strongest first (docs/EXPERIENCE.md).
 *
 * 1. N95 mask for the open parts: the trip's worst is Poor (201+) and there are open minutes.
 * 2. Enclosed mode: the trip's worst is Poor or worse, the mode is open, and a
 *    metro station is within 1 km of both ends.
 * 3. Leave later: leaving 1–3 h later is at least one AQI category better in
 *    a forecast issued within 12 h.
 *
 * Nothing is suggested without station-based evidence (High or Medium).
 */
import type { GeoPoint } from "../../types/api";
import { AQI_BANDS, getAqiBand } from "../aqi";
import { ENCLOSED_MIN_AQI, FORECAST_MAX_AGE_H, MASK_MIN_AQI, MAX_ACTIONS, METRO_NEAR_KM, MIN_OPEN_MINUTES, OPEN_MODES, type TripMode } from "./config";
import { nearestMetro } from "./route";
import type { MetroStation } from "./types";

export interface LeaveLater {
  hoursLater: number;
  leaveAt: Date;
  aqi: number;
  levelsBetter: number;
}

export type PlannedAction =
  | { kind: "mask"; openMinutes: number; mode: TripMode }
  | { kind: "enclosed"; from: MetroStation; to: MetroStation }
  | ({ kind: "leave-later" } & LeaveLater);

const rank = (aqi: number) => AQI_BANDS.indexOf(getAqiBand(aqi));

/** Two different metro stations, one within 1 km of each end; else null. */
export function metroBothEnds(from: GeoPoint, to: GeoPoint, metro: readonly MetroStation[]): { from: MetroStation; to: MetroStation } | null {
  const a = nearestMetro(from, metro);
  const b = nearestMetro(to, metro);
  if (!a || !b || a.station === b.station || a.km > METRO_NEAR_KM || b.km > METRO_NEAR_KM) return null;
  return { from: a.station, to: b.station };
}

export function findLeaveLater(input: {
  nowWorst: number;
  later: readonly { hours: number; at: Date; worst: number | null }[];
  forecastIssuedAt: string | null;
  now: Date;
}): LeaveLater | null {
  if (!input.forecastIssuedAt) return null;
  const age = input.now.getTime() - Date.parse(input.forecastIssuedAt);
  if (!Number.isFinite(age) || age > FORECAST_MAX_AGE_H * 3600_000) return null;
  const nowRank = rank(input.nowWorst);
  for (const l of input.later) {
    if (l.worst === null) continue;
    const better = nowRank - rank(l.worst);
    if (better >= 1) return { hoursLater: l.hours, leaveAt: l.at, aqi: l.worst, levelsBetter: better };
  }
  return null;
}

export function chooseActions(input: {
  /** True only for High or Medium evidence on the whole route. */
  advice: boolean;
  worst: number | null;
  openMinutes: number;
  mode: TripMode;
  metroEnds: { from: MetroStation; to: MetroStation } | null;
  leaveLater: LeaveLater | null;
}): PlannedAction[] {
  if (!input.advice || input.worst === null) return [];
  const out: PlannedAction[] = [];
  if (input.worst >= MASK_MIN_AQI && Math.round(input.openMinutes) >= MIN_OPEN_MINUTES) {
    out.push({ kind: "mask", openMinutes: Math.round(input.openMinutes), mode: input.mode });
  }
  if (input.worst >= ENCLOSED_MIN_AQI && OPEN_MODES.includes(input.mode) && input.metroEnds) {
    out.push({ kind: "enclosed", ...input.metroEnds });
  }
  if (input.leaveLater) out.push({ kind: "leave-later", ...input.leaveLater });
  return out.slice(0, MAX_ACTIONS);
}
