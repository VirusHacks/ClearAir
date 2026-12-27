/** Shapes shared by the trip rules and the /api/trip and /v1/trip responses. */
import type { AqiCategory } from "../../types/air-quality";
import type { GeoPoint } from "../../types/api";
import type { TripMode } from "./config";
import type { TripCold } from "../cold/trip";

export type { TripMode };

/** How sure a value is. The card shows the weakest level on the route. */
export type EvidenceLevel = "high" | "medium" | "low" | "unavailable";

/** Advice is given only on station-based values (High or Medium). */
export const ADVICE_LEVELS: readonly EvidenceLevel[] = ["high", "medium"];

export const EVIDENCE_RANK: Readonly<Record<EvidenceLevel, number>> = { high: 3, medium: 2, low: 1, unavailable: 0 };

/** A station that contributed to a point's value. */
export interface UsedStation {
  id: string;
  name: string;
  /** Where the station is (a public monitoring site), for its pin on the map. */
  lat: number;
  lon: number;
  distanceKm: number;
  ageMin: number;
  aqi: number;
}

/** The air at one point of the route. */
export interface PointAir {
  evidence: EvidenceLevel;
  /** Station-based AQI; null unless the evidence is High or Medium. */
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  stations: UsedStation[];
  /**
   * Low evidence only: the snapshot's zone value nearest the point (CAMS model
   * or stations more than 5 km away). Shown in "Why?", never as the headline,
   * and never used for advice.
   */
  estimate: { aqi: number; basis: "model" | "far-stations"; observedAt: string } | null;
}

/** A metro station from data/delhi-metro.json. */
export interface MetroStation {
  name: string;
  lat: number;
  lon: number;
}

/** One part of a trip in one mode. */
export interface Leg {
  mode: TripMode;
  open: boolean;
  path: GeoPoint[];
  distanceKm: number;
  minutes: number;
  /** Metro legs and the walks to and from them: the station names. */
  fromStation?: string;
  toStation?: string;
}

/** A road route from a routing service, before any rules run. */
export interface RoutedPath {
  provider: "amazon-location";
  path: GeoPoint[];
  distanceKm: number;
  minutes: number;
}

export type RouteProvider = "amazon-location" | "straight-line";

export interface AqiSummary {
  aqi: number;
  category: AqiCategory;
}

export type ActionKind = "mask" | "enclosed" | "leave-later";

export interface TripAction {
  kind: ActionKind;
  text: string;
}

export type FogLevel = "clear" | "fog" | "dense" | "unknown";

export interface FogSafety {
  level: FogLevel;
  text: string;
  /** Lowest forecast visibility during the trip, metres. */
  minVisibilityM: number | null;
  /** ISO time the fog is forecast to lift (end of the foggy run), when inside the forecast. */
  until: string | null;
  basis: "forecast";
  source: string | null;
  issuedAt: string | null;
}

export type SchoolActivity = "ok" | "ok-limit-asthma" | "hard-indoors" | "all-indoors";

export interface SchoolAnswer {
  /** Null when the school-hours air has no reliable reading. */
  activity: SchoolActivity | null;
  text: string;
  /** Worst AQI at the school over the remaining school hours (forecast after the current hour). */
  aqi: number | null;
  hoursIst: { start: number; end: number };
  note: string;
}

/** The air on the route at one hour, for the map's "now ↔ later today" slider. */
export interface TimelineHour {
  /** ISO time: now for the first entry, then the start of each forecast hour. */
  time: string;
  basis: "now" | "forecast";
  /** The air at each sampled point, in the same order as TripAnswer.samples. Null: no reliable reading. */
  samples: { aqi: number | null; pm25: number | null }[];
  worst: AqiSummary | null;
  /** Time-weighted mean PM2.5 along the route, µg/m³: drives the haze. Null when any point has no reliable reading. */
  pm25: number | null;
  /** City-wide visibility forecast for this hour, metres (one series for the whole area). Null: not forecast. */
  visibilityM: number | null;
  fogLevel: FogLevel;
}

/** The planner's own sentences for one answer, in one language. */
export interface TripText {
  headline: string;
  /** Same order as TripAnswer.actions. */
  actions: string[];
  fog: string;
  evidence: string;
  reasons: string[];
  school: { text: string; note: string } | null;
}

/** Everything the card, the "Why?" sheet and the watch need for one trip. */
export interface TripAnswer {
  glance?: { title: string; actions: string[]; fog: string; source: string };
  version: 1;
  generatedAt: string;
  trip: {
    from: GeoPoint;
    to: GeoPoint;
    mode: TripMode;
    leaveAt: string;
    /** The requested leave time had passed, so the answer is for now. */
    leaveAdjusted: boolean;
    distanceKm: number;
    minutes: number;
    openMinutes: number;
    route: RouteProvider;
    legs: Omit<Leg, "path">[];
  };
  /** How bad, in one line. "No reliable reading" when the evidence is Low or Unavailable. */
  headline: string;
  air: {
    /** "forecast" when the leave time is more than an hour away. */
    basis: "now" | "forecast";
    /** When the air forecast snapshot was collected, distinct from the trip request. */
    forecastIssuedAt: string | null;
    forecastFor: string | null;
    worst: AqiSummary | null;
    average: AqiSummary | null;
    /** Low evidence only, for "Why?". */
    estimate: (AqiSummary & { basis: "model" | "far-stations" }) | null;
  };
  /** At most two, strongest first. Empty without High or Medium evidence. */
  actions: TripAction[];
  fog: FogSafety;
  evidence: {
    level: EvidenceLevel;
    text: string;
    stationCount: number;
    oldestReadingMin: number | null;
  };
  school: SchoolAnswer | null;
  /**
   * The cold on the trip (district forecast, Open-Meteo). Absent from older
   * answers, null without a forecast. Never changes the air, actions or fog.
   */
  cold?: TripCold | null;
  /** Plain sentences explaining every action given or withheld. */
  reasons: string[];
  /** The air at each sampled point (500 m apart), for drawing the route. */
  samples: { lat: number; lon: number; aqi: number | null; pm25: number | null; evidence: EvidenceLevel }[];
  /** Now, then each forecast hour to the end of the day (India time; at least 3 more hours). */
  timeline: TimelineHour[];
  stations: UsedStation[];
  sources: { label: string; attribution: string }[];
  /** The same sentences in Hindi. Absent from older answers. */
  hi?: TripText;
  /** Present only on development fixtures: this is not a real reading. */
  test?: { fixture: string; label: string };
}
