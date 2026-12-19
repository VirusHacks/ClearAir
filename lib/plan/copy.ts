/**
 * Every sentence a ClearAir user sees about a trip. Rules (docs/EXPERIENCE.md
 * "Words"): help people breathe in less, never promise "safe", "healthy" or
 * "clean air"; sentence first, number second; always name the basis.
 */
import { CLEAN_DAY_AQI } from "../design/tokens";
import type { AqiCategory } from "../../types/air-quality";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M, FORECAST_MAX_AGE_H, HIGH_EVIDENCE, LEAVE_LATER_HOURS, MEDIUM_EVIDENCE, METRO_NEAR_KM, SCHOOL_HOURS_IST, type TripMode } from "./config";
import type { PlannedAction } from "./actions";
import type { FogResult } from "./fog";
import type { TripAnswer, AqiSummary, EvidenceLevel, RouteProvider, SchoolActivity } from "./types";
import type { WhatIfVerdict } from "./whatif";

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

export function forecastClock(time: string, now: string) {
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

// ---------------------------------------------------------------- Phone
export const PHONE = {
  title: "ClearAir — Delhi trip planner",
  description: "See air quality and forecast visibility on your trip across central Delhi.",
  brand: "ClearAir", city: "Central Delhi", compare: "Compare", back: "Back to trip",
  office: "Office", school: "School", saveOffice: "Save Office", saveSchool: "Save School",
  saveAs: "Save this destination", saved: "Saved places", change: "Replace saved place",
  from: "Starting point", to: "Destination", gps: "My location", pin: "Map pin",
  choose: "Choose a place", pick: "Choose on the map", locate: "Use my location",
  origin: "Where are you starting?", destination: "Where are you going?",
  locating: "Finding your location…", chooseFrom: "Tap the map or choose a starting point.",
  chooseTo: "Tap the map or choose a destination.",
  outside: "This map covers central Delhi. Choose a point inside the map.",
  unknown: "No reliable reading", offline: "Air data unavailable", retry: "Try again",
  noMap: "3D view unavailable. Choose places from the list.",
  why: "Why?", details: "Why this answer?", close: "Close", stations: "Stations used",
  reasons: "How we worked it out", sources: "Sources and credits", forecast: "Forecast",
  area: "These readings describe the surrounding area. They can’t distinguish individual streets.",
  none: "No recent station readings cover this trip.",
  mode: "Travel mode", time: "Leave at", now: "Leave now", set: "Set time", india: "India time",
  aq: "AQI", schoolHours: "School hours", tomorrow: "Tomorrow", today: "Today",
  test: "Test data", locationDenied: "Location unavailable. Choose a starting point below.",
  fallback: "Choose from the list to plan your trip.", trip: "Your trip",
  fogForecast: "Visibility forecast", airForecast: "Air forecast", route: "Route estimate",
  mask: "Mask", enclosed: "Enclosed travel", later: "Leave later",
  help: "Choose a destination first, then save it as Office or School.",
  changeFrom: "Change starting point", changeTo: "Change destination", cancel: "Cancel",
  estimate: "Straight-line estimate", routeService: "Amazon Location",
};

export const MODE_NAMES: Record<TripMode, string> = {
  walk: "Walk", metro: "Metro", bus: "Bus", auto: "Auto", twowheeler: "Two-wheeler", car: "Car",
};
export const TRUST = { high: "High", medium: "Medium", low: "Low", unavailable: "Unavailable" };
export const LANDMARK_NAMES = ["Connaught Place", "India Gate", "ITO", "Mandi House", "Khan Market", "Lodhi Garden", "Karol Bagh", "Chandni Chowk"];

/** A time-only selection means its next occurrence in Delhi. */
export function nextDeparture(value: string, now: Date): string {
  const [hour, minute] = value.split(":").map(Number);
  const day = 86_400_000;
  const midnight = Math.floor((now.getTime() + IST_OFFSET_MS) / day) * day - IST_OFFSET_MS;
  const time = midnight + (hour * 60 + minute) * 60_000;
  return new Date(time <= now.getTime() ? time + day : time).toISOString();
}

export function leaveLabel(iso: string | null, now: string): string {
  return iso ? forecastClock(iso, now) : PHONE.now;
}

export function stationDistance(km: number) {
  return `${km.toFixed(1)} km`;
}

function nextSchoolDay(now: string) {
  return new Date(Date.parse(now) + IST_OFFSET_MS).getUTCHours() >= SCHOOL_HOURS_IST.end;
}

export function schoolHeading(text: string, now: string) {
  return nextSchoolDay(now) ? text.replace("today", "tomorrow") : text;
}

export function schoolWindow(now: string) {
  const { start, end } = SCHOOL_HOURS_IST;
  return `${nextSchoolDay(now) ? PHONE.tomorrow : PHONE.today} · ${start} am–${end - 12} pm IST · forecast`;
}

export const JOURNEY = {
  winter: "Winter mist", mistNote: "Winter illustration · 100 m visibility",
  preview: "Preview my journey", loading: "Finding mapped streets…", exit: "Back to trip",
  error: "No connected street preview here. Try two different places in central Delhi.",
  street: "Street", follow: "Follow", above: "Aerial", rail: "Metro overview",
  play: "Play", pause: "Pause", replay: "Replay", speed: "Playback speed", seek: "Journey progress",
  estimate: "Estimated streets · illustrative scenery", road: "Central Delhi", view: "Camera view",
  air: "Compare air", airLabel: "Air", sample: "Nearest trip sample", worst: "Trip worst",
  layers: "How to show the air", natural: "Natural", particles: "Particles", aqiLayer: "AQI",
  naturalNote: "Haze follows PM2.5 on your trip. How it really looks depends on light and weather.",
  particlesNote: "Particles are illustrative: more of them means more PM2.5, not a count.",
  aqiNote: "The path is coloured by the trip reading nearest each street.",
  gap: "No reading near this street", noReading: "No reliable reading here",
  worstHere: "Trip worst · this street is away from the planned line",
  mode: (name: string) => `${name} · preview`, metro: "Metro · schematic between stations",
  back: "Back to trip", playback: "Playback",
  note: "This preview follows nearby mapped streets. The trip planner estimates its route separately. Air comes from the nearest trip sample or the trip’s worst reading where the paths diverge. Use a navigation app for directions.",
};

export function glanceText(a: TripAnswer) {
  const forecast = !!a.school || a.air.basis === "forecast";
  const air = forecast ? PHONE.airForecast + " · " + forecastSource(a.test ? PHONE.test : MAP_TEXT.airSource, a.air.forecastIssuedAt, a.generatedAt) : a.evidence.text;
  const fog = a.fog.minVisibilityM == null ? "" : PHONE.fogForecast + " · " + forecastSource(a.test ? PHONE.test : MAP_TEXT.fogSource, a.fog.issuedAt, a.generatedAt);
  return {
    title: !a.air.forecastIssuedAt && a.evidence.level === "unavailable" ? PHONE.offline : a.school?.text ?? a.headline,
    actions: a.school ? [] : a.actions.slice(0, 2).map(action => action.text),
    fog: a.fog.text,
    source: [a.test?.label, air, fog].filter(Boolean).join(" · "),
  };
}

export const WATCH = {
  connect: "Connect your watch", code: "Pairing code", send: "Approve and send trip",
  help: "Open ClearAir on your watch and enter the code it shows. Approve only your own watch.",
  privacy: "Your watch saves this trip’s rounded pins and travel mode, nothing else.",
  steps: ["Open ClearAir on your Apple Watch.", "If it already has a trip: Settings → Replace trip.", "Enter the code your watch shows below."],
  manage: "Reminders, the weekly summary and Disconnect are in the watch’s Settings. Disconnecting removes the trip and its history from the watch.",
  gps: "Choose a starting pin first. Your device location can’t be sent to the watch.",
  choose: "Choose starting pin", email: "Email", password: "Password",
  done: "Approved. Check your watch for the trip.", working: "Connecting…",
  failed: "Check your sign-in and watch code, then try again.",
  offline: "Watch pairing needs the ClearAir API. Check the server connection.",
};

export const HOME = {
  home: "Home", explore: "Explore", trips: "Trips", me: "Me", navigation: "Main navigation",
  question: "Where are you heading?", plan: "Plan a trip", start: "Choose a starting point",
  intro: "Check the air and visibility on your route before you leave.",
  privacy: "We round your location before sending it and never save it.",
  again: "Your last start was private. Use your location again or choose a place.",
  outside: "You’re outside central Delhi. Choose a starting point from the list.",
  timeout: "Location took too long. Choose a starting point below or try again.",
  coverage: "Central Delhi pilot", edit: "Edit trip",
  refresh: "Refresh", preview: "Preview in 3D", recenter: "Recenter", list: "Places",
  outlook: "Trip outlook · AQI", gap: "No reading", checked: "Checked",
  offline: "You’re offline", reconnect: "Reconnect to check this trip. You can still edit your plan.",
  failure: "We couldn’t reach the trip service. Check your connection and try again.",
  missing: "There isn’t enough recent data for air quality advice. You can check again or edit your trip.",
  empty: "No trip planned yet", emptyHint: "Choose where you’re starting and where you’re going. Your plan will appear here.",
  current: "Current plan", view: "View trip", local: "On this device", watch: "Apple Watch",
  storage: "This browser remembers your manual pins, saved places, recent public places, travel mode and departure time. Your searches, device location and answers aren’t saved.",
  remove: "Remove local data", confirm: "Remove data", removed: "Your plan and saved places were removed.",
  warning: "Remove this plan, saved places and recent places from this browser? This won’t change a paired watch.",
  watchHint: "Plan a trip first to send it to your watch.",
  planHint: "Choose a place from the list or pick a point on the map.",
  loadingMap: "Loading the Delhi map…",
  savedHint: "Choose a destination to save it for next time.",
  from: "From", to: "To", india: "IST",
  saveAs: "Save as",
};

export function delhiTime(iso: string) {
  if (!iso) return HOME.india;
  const date = new Date(iso);
  const day = date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });
  return `${day} · ${clock(date)} IST`;
}

export const PLACES = {
  home: "Home", custom: "Custom", saveHome: "Save Home", save: "Save", add: "Save a place", manage: "Manage",
  rename:"Rename", remove:"Remove", undo:"Undo", deleted:"Removed from this device.", label:"Place name",
  recent:"Recent places", clearRecent:"Clear recent places", noRecent:"Places you select from search appear here.",
  hint:"Choose a manual start or destination to save.", customHint:"Give this place a name",
  duplicate:"Use a different name for each place.", choose:"Which place?", 
  landmark:"Landmark", metro:"Metro station", swap:"Swap places", clear:"Clear search",
  search:"Search places or metro stations", none:"No places found", try:"Try a landmark, a metro station or another spelling.",
  pilot:"Only central Delhi is covered. Search stays on this device.",
  outline:"The dashed outline marks the pilot area.", 
  privateSwap:"Your device location can’t become a destination. Choose a place for To.",
  show:"Show trip", chooseFrom:"Choose where to start", chooseTo:"Choose where to go",
  expired:"That departure has passed. Showing the trip for leaving now.",
};
export const COMPARE = {
  title:"Compare options", or:" or ", current:"Current", option:"Alternative", mode:"Travel mode", time:"Departure",
  modeHint:"Choose another mode for the same departure.", timeHint:"Keep the same travel mode and change when you leave.",
  check:"Check time", loading:"Checking this option…", apply:"Apply", retry:"Try again",
  error:"We couldn’t check this option. Your current plan is unchanged.",
  expired:"This departure has passed. Choose a new time.", same:"Choose a different departure.",
  total:"Trip time", open:"In the open", air:"Trip AQI", fog:"Visibility forecast", evidence:"Evidence",
  routing:"Route and time", 
  visibility:(metres:number)=>metres>=1000?`${Number((metres/1000).toFixed(1))} km`:`${metres} m`, noForecast:"No visibility forecast", minutes:(value:number)=>`${value} min`,
  checked:(time:string)=>`Checked ${clock(new Date(time))} IST`,
  change:"Choose an option", locked:"Current trip unavailable. Refresh it and try again.",
};

export const WHATIF = {
  title: "What if",
  intro: "Same places. Change one thing and see what happens to your trip.",
  mode: "Travel mode", time: "Departure",
  modeHint: "Every way to travel, leaving at the same time.",
  timeHint: "The same way to travel, leaving now or in the next few hours.",
  current: "Your plan", option: "Option", outdoors: "outdoors", total: "total",
  visibility: "Visibility (forecast)", noVisibility: "Not forecast",
  unreliable: "No reliable reading", failed: "Couldn’t check", checking: "Checking…",
  expired: "Departure passed",
  other: "Other time", add: "Check",
  apply: "Use this option", suggested: "Suggested",
  basis: "Trip AQI is the worst on the route. Times are estimates. Visibility is a separate forecast and never changes AQI.",
  retry: "Check again",
  laterBy: (h: number) => (h === 0 ? "Now" : `In ${h} h`),
};

/** One sentence for the what-if verdict. Never a percentage, never a health claim. */
export function whatIfVerdictText(v: WhatIfVerdict, label: string, savedMinutes: number): string {
  switch (v.kind) {
    case "better":
      return v.reason === "open"
        ? `${label} keeps you outdoors ${savedMinutes} min less, with the same air.`
        : `${label}: the air on your trip is one AQI category better or more (forecast).`;
    case "tie":
      return `${label} each keep you outdoors ${savedMinutes} min less, with the same air. Pick the one that suits you.`;
    case "current":
      return "None of these is clearly better than your plan.";
    case "partial":
      return "None of the options we could check is better. Some had no reliable reading, so we can’t be sure.";
    case "unreliable":
      return "There’s no reliable reading for your current plan, so we can’t suggest a better option.";
    default:
      return "Checking each option…";
  }
}

export const HISTORY = {
  title: "Completed trips",
  empty: "No completed trips on this phone. Planning a trip doesn’t count as making it.",
  where: "Trips are recorded only when you start and finish them on Apple Watch. Your 7-day summary stays on the watch: Trip → This week.",
};

export const SHARE = {
  title: "Share trip air", button: "Share", copy: "Copy", copied: "Copied. Paste it wherever you like.",
  failed: "Couldn’t copy. Select the text and copy it instead.",
  intro: "Check what will be shared. Nothing is sent until you choose Share or Copy.",
  privacy: "Not included: your location, your saved places or where they are, map pins, coordinates or links.",
  start: "A start in central Delhi", end: "A place in central Delhi",
  heading: (when: string) => `ClearAir · ${when}`,
  trip: (from: string, to: string, mode: string, leave: string) => `${from} → ${to} · ${mode} · ${leave}`,
  onTheWay: "On the way:", atSchool: "At school",
  evidence: (level: string, text: string) => `${level} evidence · ${text}`,
  schoolNote: "School-hours guidance from public forecasts; not an official closure notice. Follow your school.",
  footer: "From public monitoring stations and forecasts. Readings describe the area, not individual streets.",
};

export const SCHOOL_CARD = {
  at: "At school",
  way: "On the way",
  worst: "worst over school hours at the school",
  official: "This is guidance from forecasts, not an official closure notice.",
};

export const FAILURE = {
  title: "Something went wrong",
  body: "ClearAir hit a problem showing this screen. Your saved trip and places are still on this device.",
  retry: "Try again", home: "Go to your trip",
  missing: "Page not found",
  missingBody: "This page doesn’t exist. Your trip planner is one tap away.",
};
