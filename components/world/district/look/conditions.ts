import type { Air } from "./types";

// LOOK: smog curve constants (floor in ug/m3, span in ug/m3, gamma exponent)
const SMOG_FLOOR_PM25 = 30;
const SMOG_SPAN_PM25 = 220;
const SMOG_EXPONENT = 0.8;

// LOOK: fog curve visibility bounds in metres (clear at >=5km, full at <=100m)
const FOG_CLEAR_VIS_M = 5000;
const FOG_DENSE_VIS_M = 100;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Maps measured PM2.5 (ug/m3) to 0..1 smog severity.
 * Returns null when no fresh nearby station reading exists (never use modelled fallback).
 */
export function smogFromPm25(pm25: number | null): number | null {
  if (pm25 === null || !Number.isFinite(pm25)) return null;
  const t = clamp((pm25 - SMOG_FLOOR_PM25) / SMOG_SPAN_PM25, 0, 1);
  return Math.pow(t, SMOG_EXPONENT);
}

/**
 * Maps forecast visibility (metres) to 0..1 fog density using a log curve:
 * 0 at 5 km or more, 1 at 100 m or less. Returns null when there is no forecast.
 */
export function fogFromVisibility(visibilityM: number | null): number | null {
  if (visibilityM === null || !Number.isFinite(visibilityM)) return null;
  if (visibilityM >= FOG_CLEAR_VIS_M) return 0;
  if (visibilityM <= FOG_DENSE_VIS_M) return 1;
  const lo = Math.log(FOG_DENSE_VIS_M);
  const hi = Math.log(FOG_CLEAR_VIS_M);
  return clamp((hi - Math.log(visibilityM)) / (hi - lo), 0, 1);
}

/** Converts live station PM2.5 and forecast visibility into scene Air values. */
export function airFromReadings(pm25: number | null, visibilityM: number | null): Air {
  return {
    smog: smogFromPm25(pm25),
    fog: fogFromVisibility(visibilityM),
  };
}
