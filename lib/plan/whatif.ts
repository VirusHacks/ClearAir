/**
 * Which of a handful of real trip answers is clearly better than the current plan.
 * Pure, no network. The options are the same endpoints with one thing changed:
 * the travel mode (same departure) or the departure (same mode).
 *
 * The same evidence rules as the trip card apply: only station-based readings
 * (High or Medium) can be compared, and a forecast older than 12 hours is ignored.
 * When anything needed is missing, there is no winner, and the verdict says why.
 */
import { AQI_BANDS } from "../aqi";
import { FORECAST_MAX_AGE_H, WHATIF_MIN_OPEN_SAVING_MIN, type TripMode } from "./config";
import { ADVICE_LEVELS, type TripAnswer } from "./types";

export type WhatIfAxis = "mode" | "time";

export interface WhatIfOption {
  mode: TripMode;
  /** ISO departure; null = leave now. */
  leaveAt: string | null;
  answer: TripAnswer | null;
  status: "loading" | "ready" | "error" | "expired";
}

export type WhatIfVerdict =
  | { kind: "better"; index: number; reason: "category" | "open" }
  | { kind: "tie"; indexes: number[] }
  /** Everything was checked and nothing is clearly better than the current plan. */
  | { kind: "current" }
  /** Nothing checked is better, but some options had no reliable reading or failed. */
  | { kind: "partial" }
  /** The current plan has no reliable reading, so no option can be judged against it. */
  | { kind: "unreliable" }
  | { kind: "pending" };

/** Station-based air, and a fresh forecast when the departure is forecast. */
export function comparable(a: TripAnswer | null): a is TripAnswer & { air: { worst: NonNullable<TripAnswer["air"]["worst"]> } } {
  if (!a || !a.air.worst || !ADVICE_LEVELS.includes(a.evidence.level)) return false;
  if (a.air.basis !== "forecast") return true;
  const issued = a.air.forecastIssuedAt ? Date.parse(a.air.forecastIssuedAt) : NaN;
  const age = Date.parse(a.generatedAt) - issued;
  return Number.isFinite(age) && age <= FORECAST_MAX_AGE_H * 3600_000;
}

const rank = (a: TripAnswer) => AQI_BANDS.findIndex((b) => b.category === a.air.worst!.category);

/** Option 0 is the current plan. */
export function verdict(axis: WhatIfAxis, options: readonly WhatIfOption[]): WhatIfVerdict {
  if (options.some((o) => o.status === "loading")) return { kind: "pending" };
  const current = options[0]?.answer ?? null;
  if (!comparable(current)) return { kind: "unreliable" };
  const r0 = rank(current);
  const open0 = current.trip.openMinutes;
  let missing = false;
  const better: { index: number; rank: number; open: number; reason: "category" | "open" }[] = [];
  options.forEach((option, index) => {
    if (index === 0) return;
    if (!comparable(option.answer) || option.status !== "ready") {
      missing = true;
      return;
    }
    const r = rank(option.answer);
    const open = option.answer.trip.openMinutes;
    // A better category without more time outdoors, or the same category with clearly less time outdoors.
    if (r < r0 && open <= open0) better.push({ index, rank: r, open, reason: "category" });
    else if (r === r0 && open0 - open >= WHATIF_MIN_OPEN_SAVING_MIN) better.push({ index, rank: r, open, reason: "open" });
  });
  if (!better.length) return { kind: missing ? "partial" : "current" };
  better.sort((a, b) => a.rank - b.rank || a.open - b.open || a.index - b.index);
  const best = better[0];
  const tied = better.filter((b) => b.rank === best.rank && b.open === best.open);
  // Later departures are listed in time order: the earliest equal option is the useful one.
  if (axis === "mode" && tied.length > 1) return { kind: "tie", indexes: tied.map((t) => t.index) };
  return { kind: "better", index: best.index, reason: best.reason };
}
