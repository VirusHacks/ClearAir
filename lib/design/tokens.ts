/**
 * The single source of ClearAir's visual tokens, shared by the UI and the 3D
 * scene (docs/DESIGN_SYSTEM.md): the AQI colours, the smog and fog colours,
 * and how strongly the air and the fog are drawn. Each is a fixed function of
 * the measurement, so the same air always looks the same, and nothing is
 * exaggerated for drama.
 */
import type { AqiCategory } from "../../types/air-quality";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M } from "../plan/config";

/** CPCB categories: the colour and the text colour that stays legible on it. */
export const AQI_COLORS: Readonly<Record<AqiCategory, { color: string; ink: string }>> = {
  Good: { color: "#2f9e44", ink: "#ffffff" },
  Satisfactory: { color: "#94c947", ink: "#1f2a10" },
  Moderate: { color: "#f5c518", ink: "#3a2c00" },
  Poor: { color: "#f08c00", ink: "#ffffff" },
  "Very Poor": { color: "#e03131", ink: "#ffffff" },
  Severe: { color: "#7d1d2f", ink: "#ffffff" },
};

/** Upper AQI of each category, in order (CPCB). */
const AQI_UPPER: readonly [number, AqiCategory][] = [
  [50, "Good"],
  [100, "Satisfactory"],
  [200, "Moderate"],
  [300, "Poor"],
  [400, "Very Poor"],
  [Infinity, "Severe"],
];

/** The colour of an AQI value: its category's colour, nothing in between. */
export function aqiColor(aqi: number): string {
  const v = Number.isFinite(aqi) ? Math.min(500, Math.max(0, Math.round(aqi))) : 0;
  return AQI_COLORS[AQI_UPPER.find(([max]) => v <= max)![1]].color;
}

/** Continuous ramp for heatmaps only (neighbouring zones blend); discrete UI uses aqiColor. */
export const AQI_GRADIENT: readonly (readonly [number, string])[] = [
  [0, "#2f9e44"],
  [75, "#94c947"],
  [150, "#f5c518"],
  [250, "#f08c00"],
  [350, "#e03131"],
  [450, "#7d1d2f"],
];

/** Smog: a warm brown-grey haze (particles of the same tone). */
export const SMOG_COLOR = "#9a8b76";
/** The darker specks that stand for smog particles in a legend swatch. */
export const SMOG_SPECK_COLOR = "#5a4c38";
/** Fog: one cool grey-blue scale, never mixed with the air. */
export const FOG_COLOR = "#9fb3c8";
/** No reliable reading: grey hatching, never an air colour. */
export const UNKNOWN_COLOR = "#8c8c8c";

/** The "clean day" comparison: the same view at this AQI (an illustration, not a forecast). */
export const CLEAN_DAY_AQI = 50;
/** PM2.5 (µg/m³) at AQI 50 on the CPCB scale (tested against lib/aqi.ts). */
export const CLEAN_DAY_PM25 = 30;

/** Below this PM2.5 no haze is drawn; at and above HAZE_FULL_PM25 the haze is at its maximum. */
const HAZE_START_PM25 = 12;
const HAZE_FULL_PM25 = 300;
export const MAX_PARTICLES = 1800;

const hazeFraction = (pm25: number | null) =>
  pm25 === null || !Number.isFinite(pm25) ? 0 : Math.min(1, Math.max(0, (pm25 - HAZE_START_PM25) / (HAZE_FULL_PM25 - HAZE_START_PM25)));

/**
 * How thick the haze is, 0 (none) to 1 (maximum), from PM2.5 in µg/m³.
 * Rises fastest at low levels, where the eye notices haze first. Unknown
 * PM2.5 is 0: the caller says "No reliable reading" instead of drawing air.
 */
export function hazeDensity(pm25: number | null): number {
  return hazeFraction(pm25) ** 0.8;
}

/** The smog haze over the city is never more opaque than this (the map stays readable). */
export const MAX_SMOG_OPACITY = 0.55;

/** Opacity of the brown haze over the city, from PM2.5: a fixed share of hazeDensity. */
export function smogOpacity(pm25: number | null): number {
  return MAX_SMOG_OPACITY * hazeDensity(pm25);
}

/** Floating particles drawn, in proportion to PM2.5 above the start level. */
export function particleCount(pm25: number | null): number {
  return Math.round(MAX_PARTICLES * hazeFraction(pm25));
}

export type FogStepLevel = "clear" | "mist" | "fog" | "dense" | "very-dense";

/** Five steps from clear to very dense fog; "fog" and "dense" use the limits in lib/plan/config.ts. */
export const FOG_STEPS: readonly { level: FogStepLevel; below: number; opacity: number }[] = [
  { level: "very-dense", below: 50, opacity: 0.8 },
  { level: "dense", below: DENSE_FOG_VISIBILITY_M, opacity: 0.6 },
  { level: "fog", below: FOG_VISIBILITY_M, opacity: 0.38 },
  { level: "mist", below: 1000, opacity: 0.16 },
  { level: "clear", below: Infinity, opacity: 0 },
];

export function fogStep(visibilityM: number): (typeof FOG_STEPS)[number] {
  return FOG_STEPS.find((s) => visibilityM < s.below)!;
}

/** Opacity of the fog veil for a forecast visibility in metres; no data draws no fog. */
export function fogOpacity(visibilityM: number | null): number {
  return visibilityM === null || !Number.isFinite(visibilityM) ? 0 : fogStep(visibilityM).opacity;
}
