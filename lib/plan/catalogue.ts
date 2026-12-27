/**
 * The named places ClearAir knows by heart: the pilot landmarks and the other
 * names people use for them and for metro stations. Data only, with no map or
 * store imports, so the trip screens (lib/plan/places.ts) and Ask ClearAir
 * (lib/ask/places.ts, which also runs in Lambda) share one list.
 */
import type { GeoPoint } from "../../types/api";
import { LANDMARK_NAMES } from "./copy";

const LANDMARK_POINTS: readonly [number, number][] = [
  [28.632, 77.219], [28.613, 77.229], [28.629, 77.241], [28.625, 77.234],
  [28.6, 77.227], [28.593, 77.219], [28.645, 77.189], [28.656, 77.23],
];

/** The pilot landmarks, in LANDMARK_NAMES order. */
export const LANDMARKS: readonly { name: string; point: GeoPoint }[] = LANDMARK_POINTS.map(([lat, lon], i) => ({ name: LANDMARK_NAMES[i], point: { lat, lon } }));

/** Other names for landmarks and metro stations. */
export const PLACE_ALIASES: Readonly<Record<string, string[]>> = {
  "Connaught Place": ["CP", "Connaught Circus"],
  "India Gate": ["India Gate Memorial"],
  "Lodhi Garden": ["Lodi Garden", "Lodhi Gardens"],
  "Rajiv Chowk": ["CP metro", "Connaught Place metro"],
  "Jawaharlal Nehru Stadium": ["JLN Stadium"],
  "New Delhi": ["NDLS"],
  "A.I.I.M.S.": ["AIIMS Hospital"],
  "IGI Airport": ["Delhi Airport", "Terminal 3", "T3"],
  "Kashmere Gate": ["Kashmiri Gate", "ISBT"],
  "Lal Quila": ["Red Fort", "Lal Qila"],
  "Barakhambha Road": ["Barakhamba Road"],
  "Ramakrishna Ashram Marg": ["RK Ashram Marg"],
  "Supreme Court": ["Pragati Maidan"],
  "Sarai Kale Khan - Nizamuddin": ["Hazrat Nizamuddin", "Nizamuddin", "NZM"],
};
