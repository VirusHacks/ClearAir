import { smogFromPm25 } from "../world/district/look/conditions";

export type PreviewSmogBand = "low" | "high";

export const INDIA_GATE_PREVIEWS = {
  "day-low": "/previews/india-gate-day-low.webp",
  "day-high": "/previews/india-gate-day-high.webp",
  "night-low": "/previews/india-gate-night-low.webp",
  "night-high": "/previews/india-gate-night-high.webp",
} as const;

// LOOK: PM2.5 threshold (smog >= 0.45, ~110 ug/m3) for switching Start preview to high smog
const HIGH_SMOG_THRESHOLD = 0.45;

/**
 * Picks one of the four pre-rendered India Gate WebP previews from Delhi time
 * (day/night) and measured nearby PM2.5. When no fresh reading is available
 * (`pm25 === null`), defaults to low smog.
 */
export function chooseIndiaGatePreview({ night, pm25 }: { night: boolean; pm25: number | null }): string {
  const smog = smogFromPm25(pm25);
  const band: PreviewSmogBand = smog !== null && smog >= HIGH_SMOG_THRESHOLD ? "high" : "low";
  const key = `${night ? "night" : "day"}-${band}` as keyof typeof INDIA_GATE_PREVIEWS;
  return INDIA_GATE_PREVIEWS[key];
}
