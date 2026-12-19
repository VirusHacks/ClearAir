import { COLD_MAX_C, COLD_WAVE_MIN_C, LAYERS_FEELS_LIKE_C, SEVERE_COLD_WAVE_MIN_C } from "./config";

export type ColdLevel = "severe-cold-wave" | "cold-wave" | "cold" | "cool" | "unknown";

/**
 * Cold-wave bands use the forecast overnight minimum only (IMD's criteria).
 * "Cold" also counts a cold feels-like. Without a minimum there is no level.
 */
export function coldLevel(minC: number | null, feelsLikeC: number | null): ColdLevel {
  if (minC === null) return "unknown";
  if (minC <= SEVERE_COLD_WAVE_MIN_C) return "severe-cold-wave";
  if (minC <= COLD_WAVE_MIN_C) return "cold-wave";
  if (minC <= COLD_MAX_C || (feelsLikeC !== null && feelsLikeC <= COLD_MAX_C)) return "cold";
  return "cool";
}

export function layersAdvice(feelsLikeC: number | null): boolean {
  return feelsLikeC !== null && feelsLikeC <= LAYERS_FEELS_LIKE_C;
}
