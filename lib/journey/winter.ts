import { getAqiColor } from "../aqi";
import { hazeDensity, particleCount } from "../design/tokens";

export const WINTER_VISIBILITY_M = 100;

/**
 * What the street preview layers show.
 * - natural: haze from PM2.5 only, as the air might look
 * - particles: the same haze plus illustrative floating particles
 * - aqi: the same haze plus the path coloured by each reading's AQI
 */
export type AirLayer = "natural" | "particles" | "aqi";

export function winterAir(pm: number | null, visibility: number | null, illustrate: boolean, layer: AirLayer = "particles") {
  const metres = illustrate ? WINTER_VISIBILITY_M : visibility;
  // Beer–Lambert extinction at 5% contrast. One map unit spans ten metres.
  return {
    unknown: pm === null,
    haze: hazeDensity(pm),
    particles: layer === "particles" ? particleCount(pm) : 0,
    mist: metres === null ? 0 : 30 / Math.max(25, metres),
  };
}

/** Grey for a stretch without a reliable reading: never one of the AQI colours. */
export const UNKNOWN_SEGMENT = "#8a96a3";
export function segmentColour(aqi: number | null): string {
  return aqi == null ? UNKNOWN_SEGMENT : getAqiColor(aqi);
}
