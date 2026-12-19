/**
 * Winter cold thresholds. Starting values: check them against IMD before launch.
 *
 * IMD (plains) absolute criteria: a cold wave when the minimum temperature is
 * 4 °C or below, a severe cold wave at 2 °C or below. "Cold" and the layers
 * advice are ClearAir's own bands for people outdoors, not IMD terms.
 */
export const SEVERE_COLD_WAVE_MIN_C = 2;
export const COLD_WAVE_MIN_C = 4;
/** Overnight minimum or feels-like at or below this: "cold". */
export const COLD_MAX_C = 10;
/** Feels-like (apparent temperature) at or below this: wear layers. */
export const LAYERS_FEELS_LIKE_C = 10;
/** Shelter data older than this shows its age prominently. */
export const SHELTER_STALE_HOURS = 36;
/** Summer shelters are not offered between these IST dates (month, day). */
export const WINTER_SEASON = { from: [11, 1], to: [3, 15] } as const;
