/**
 * Every sentence a ClearAir user sees about a trip. Rules (docs/EXPERIENCE.md
 * "Words"): help people breathe in less, never promise "safe", "healthy" or
 * "clean air"; sentence first, number second; always name the basis.
 */
import { CLEAN_DAY_AQI } from "../design/tokens";
import type { AqiCategory } from "../../types/air-quality";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M, FORECAST_MAX_AGE_H, HIGH_EVIDENCE, LEAVE_LATER_HOURS, MEDIUM_EVIDENCE, METRO_NEAR_KM, type TripMode } from "./config";
import type { PlannedAction } from "./actions";
import type { FogResult } from "./fog";
import type { AqiSummary, EvidenceLevel, RouteProvider, SchoolActivity } from "./types";

const IST_OFFSET_MS = 5.5 * 3600_000;

/** "9 am", "10:30 am", "12 pm" in India time. */
export function clock(d: Date): string {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const h24 = ist.getUTCHours();
  const m = ist.getUTCMinutes();
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h24 < 12 ? "am" : "pm"}`;
}

/** "20 min", "1 h 40 min", "2 h". */
export function duration(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

const levels = (n: number) => (n === 1 ? "one level" : n === 2 ? "two levels" : `${n} levels`);

export const NO_RELIABLE_READING = "No reliable reading";

export function headline(worst: AqiSummary | null, forecastFor: Date | null): string {
  if (!worst) return NO_RELIABLE_READING;
  return forecastFor ? `${worst.category} on your trip (forecast for ${clock(forecastFor)})` : `${worst.category} on your trip`;
}

const RIDE: Record<TripMode, string> = { walk: "walk", metro: "metro ride", bus: "bus ride", auto: "auto ride", twowheeler: "two-wheeler ride", car: "car ride" };

export function actionText(a: PlannedAction, ctx: { metroRide: boolean }): string {
  switch (a.kind) {
    case "mask": {
      const what = a.mode === "metro" ? (ctx.metroRide ? "walk to and from the metro" : "walk") : RIDE[a.mode];
      return `Mask on (N95) for the ${a.openMinutes}-min ${what}`;
    }
    case "enclosed":
      return `Take the metro instead: ${a.from.name} and ${a.to.name} are within ${METRO_NEAR_KM} km of each end`;
    case "leave-later":
      return `Leave at ${clock(a.leaveAt)}? Air ${levels(a.levelsBetter)} better (forecast)`;
  }
}

export function fogText(f: FogResult): string {
  const until = f.until ? ` until ${clock(new Date(f.until))}` : "";
  switch (f.level) {
    case "dense":
      return `Dense fog${until}: take care crossing; buses may be slow`;
    case "fog":
      return `Fog${until}: take care on roads`;
    case "clear":
      return "No fog in the forecast for your trip";
    case "unknown":
      return "Fog forecast unavailable";
  }
}

export function evidenceText(level: EvidenceLevel, stationCount: number, oldestReadingMin: number | null, dataUnavailable: boolean): string {
  if (level === "high" || level === "medium") {
    return `${stationCount} station${stationCount === 1 ? "" : "s"} on your route, read ${duration(oldestReadingMin ?? 0)} ago`;
  }
  if (level === "low") return `No fresh station within ${MEDIUM_EVIDENCE.radiusKm} km of part of your route`;
  return dataUnavailable ? "Live air data is unavailable right now" : "No readings for your route";
}

export const SCHOOL_TEXT: Readonly<Record<SchoolActivity, string>> = {
  ok: "Outdoor PE today: OK",
  "ok-limit-asthma": "Outdoor PE today: OK; keep hard exercise short for children with asthma",
  "hard-indoors": "Outdoor PE today: keep hard exercise indoors",
  "all-indoors": "Outdoor PE today: move indoors",
};

export function schoolText(activity: SchoolActivity | null): string {
  return activity ? SCHOOL_TEXT[activity] : `Outdoor PE today: ${NO_RELIABLE_READING.toLowerCase()}`;
}

export const SCHOOL_NOTE = "Delhi's GRAP orders override this when they are in force.";

// ---------------------------------------------------------------- Reasons ("Why?")

export const reasons = {
  air(worst: AqiSummary, average: AqiSummary, minutes: number, evidence: EvidenceLevel, forecastFor: Date | null): string {
    const basis = evidence === "high" ? `a station within ${HIGH_EVIDENCE.radiusKm} km` : `stations within ${MEDIUM_EVIDENCE.radiusKm} km`;
    const when = forecastFor ? `, forecast for ${clock(forecastFor)}` : "";
    return `Worst on your route: AQI ${worst.aqi} (${worst.category}); average ${average.aqi} over ${duration(minutes)}, from ${basis}${when}.`;
  },
  open(openMinutes: number, totalMinutes: number): string {
    if (openMinutes < 1) return "The whole trip is enclosed.";
    if (Math.round(openMinutes) >= Math.round(totalMinutes)) return `All ${duration(totalMinutes)} are in the open air.`;
    return `${duration(openMinutes)} of the ${duration(totalMinutes)} are in the open air.`;
  },
  maskGiven: "N95 mask: the air is Poor or worse and part of the trip is in the open.",
  maskEnclosed: "No mask advice: the whole trip is enclosed.",
  maskBelowPoor: "No mask advice: the air on your route is better than Poor.",
  enclosedGiven: `Metro suggested: a station is within ${METRO_NEAR_KM} km of both ends.`,
  enclosedNoStations: `No metro suggestion: there is no station within ${METRO_NEAR_KM} km of both ends.`,
  enclosedAlready: "No change of mode: you are already travelling enclosed.",
  leaveLaterGiven(hoursLater: number, aqi: number, category: AqiCategory): string {
    return `Leaving ${hoursLater} h later, the forecast is AQI ${aqi} (${category}) on your route.`;
  },
  leaveLaterNone: `No better time to leave in the next ${Math.max(...LEAVE_LATER_HOURS)} h of the forecast.`,
  leaveLaterOldForecast: `No timing advice: the forecast is more than ${FORECAST_MAX_AGE_H} h old or missing.`,
  noAdvice(level: EvidenceLevel): string {
    return level === "low"
      ? `No advice: part of your route has no station reading from the last ${MEDIUM_EVIDENCE.maxAgeMin / 60} h within ${MEDIUM_EVIDENCE.radiusKm} km.`
      : "No advice: there are no readings for part of your route.";
  },
  estimate(aqi: number, category: AqiCategory, basis: "model" | "far-stations"): string {
    return basis === "model"
      ? `Model estimate only: AQI ${aqi} (${category}) from the CAMS model (~45 km grid). Not used for advice.`
      : `Estimate only: AQI ${aqi} (${category}) from stations more than ${MEDIUM_EVIDENCE.radiusKm} km away. Not used for advice.`;
  },
  dataUnavailable: "Live air data is unavailable right now, so there is no reading or advice.",
  fog(f: FogResult): string {
    if (f.level === "unknown") return "Fog: no usable visibility forecast for your trip.";
    return `Fog: lowest visibility forecast during your trip is ${f.minVisibilityM} m (fog below ${FOG_VISIBILITY_M} m, dense fog below ${DENSE_FOG_VISIBILITY_M} m).`;
  },
  fogSeparate: "Fog is a weather forecast, shown separately: it never changes the AQI.",
  route(provider: RouteProvider): string {
    return provider === "amazon-location" ? "Route and travel time from Amazon Location Service." : "Route is a straight-line estimate; times are approximate.";
  },
  leaveAdjusted: "Your leave time has passed, so this is for leaving now.",
  samePlace: "From and To are the same place.",
  metroWalkOnly: "Both ends are nearest the same metro station (or none is known), so this trip is a walk.",
};

// ---------------------------------------------------------------- Sources ("Why?")

export const SOURCE_TEXT = {
  metro: "Delhi metro stations (OpenStreetMap)",
  osm: "© OpenStreetMap contributors (ODbL)",
  route: "Route: Amazon Location Service",
  routeAttribution: "Amazon Location Service",
};

// ---------------------------------------------------------------- Map

export const MAP_TEXT = {
  /** Shown instead of the 3D map when this browser cannot draw it. */
  unavailable: "The 3D map of Delhi can't be shown in this browser.",
  /** Screen-reader heading for the map screen. */
  heading: "ClearAir: a 3D map of central Delhi",
  from: "From",
  to: "To",
  loading: "Loading your trip…",
  failed: "Couldn't load your trip",
  /** Testing only, until the trip input arrives (Stage 5). */
  noTrip: "Open /app?from=lat,lon&to=lat,lon to see a trip",
  legendTitle: "On the map",
  smog: "Smog",
  smogKey: "Brown haze and specks",
  fog: "Fog",
  fogKey: "Cool grey veil",
  route: "Your route",
  routeKey: "Coloured by the air at each point",
  noReading: "No reliable PM2.5 reading",
  fogUnknown: "Fog forecast unavailable",
  compareLabel: "Compare the air on your trip",
  later: "Later today",
  clean: "Clean day",
  today: "Today",
  now: "Now",
  cleanValue: `Clean day (AQI ${CLEAN_DAY_AQI})`,
  cleanNote: `AQI ${CLEAN_DAY_AQI} illustration, not a forecast`,
  laterOvernight: "Next hours",
  noComparison: "No reading to compare",
  illustration: "Illustration",
  stationSource: "Stations",
  fogSource: "Open-Meteo",
  airSource: "CAMS + stations",
  forecast: "Forecast",
  test: "Test data",
  unknownAge: "Age unavailable",
};

/** The smog line of the legend: the route's PM2.5 and its basis. */
export function smogValue(pm25: number | null, basis: "now" | "forecast" | "clean"): string {
  if (pm25 === null) return MAP_TEXT.noReading;
  const v = `PM2.5 ${Math.round(pm25)} µg/m³ on your route`;
  return basis === "now" ? `${v} (stations)` : basis === "forecast" ? `${v} (forecast)` : `${v} (illustration)`;
}

/** The fog line of the legend: visibility is always a forecast. */
export function fogValue(visibilityM: number | null): string {
  if (visibilityM === null) return MAP_TEXT.fogUnknown;
  return visibilityM >= 1000 ? `Visibility ${(visibilityM / 1000).toFixed(visibilityM >= 10_000 ? 0 : 1)} km (forecast)` : `Visibility ${visibilityM} m (forecast)`;
}

export function forecastSource(source: string, issuedAt: string | null, generatedAt: string): string {
  const minutes = issuedAt ? (Date.parse(generatedAt) - Date.parse(issuedAt)) / 60000 : NaN;
  return `${source} · ${Number.isFinite(minutes) ? readingAge(minutes) : MAP_TEXT.unknownAge}`;
}

export function isTomorrow(time: string, now: string): boolean {
  const day = (t: string) => Math.floor((Date.parse(t) + IST_OFFSET_MS) / 86_400_000);
  return day(time) > day(now);
}

function forecastClock(time: string, now: string) {
  return `${isTomorrow(time, now) ? "tomorrow " : ""}${clock(new Date(time))}`;
}

/** What the map is showing: now, a forecast hour or the clean-day illustration. */
export function viewBasis(basis: "now" | "forecast" | "clean", time: string, now = time): string {
  if (basis === "now") return MAP_TEXT.now;
  if (basis === "forecast") return `Forecast for ${forecastClock(time, now)}`;
  return MAP_TEXT.cleanNote;
}

/** The worst air on the route, as a word and a number (colour is never alone). */
export function routeWorst(worst: AqiSummary | null): string {
  return worst ? `${worst.category} · AQI ${worst.aqi} at worst` : NO_RELIABLE_READING;
}

/** Slider position, read out: "Now", "7 pm (forecast)", "Today", "Clean day (AQI 50)". */
export function sliderValue(kind: "later" | "clean", index: number, time: string, now = time): string {
  if (kind === "clean") return index >= 1 ? MAP_TEXT.cleanValue : MAP_TEXT.today;
  return index === 0 ? MAP_TEXT.now : `${forecastClock(time, now)} (forecast)`;
}

export function readingAge(ageMin: number): string {
  return ageMin < 0.5 ? "Just now" : `${duration(ageMin)} ago`;
}

/** Under a station pin: its reading and how old it is. */
export function stationPinText(aqi: number, category: string, ageMin: number): string {
  return `${category} ${aqi} · read ${duration(ageMin)} ago`;
}

/** Shown with any answer built from a development fixture. */
export const TEST_DATA_LABEL = "Test data, not a real reading";
