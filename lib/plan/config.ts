/**
 * Every threshold of the trip rules (docs/EXPERIENCE.md "Rules"), as named
 * constants. These are starting values for the prototype, not validated
 * standards: change them here and nowhere else.
 */

/** Travel modes offered on the card, in chip order. */
export const TRIP_MODES = ["walk", "metro", "bus", "auto", "twowheeler", "car"] as const;
export type TripMode = (typeof TRIP_MODES)[number];
export const DEFAULT_MODE: TripMode = "metro";

/**
 * Modes where you breathe the outside air. Metro, bus (taken as an AC bus)
 * and car count as enclosed. A metro trip still has open walks to and from
 * the stations.
 */
export const OPEN_MODES: readonly TripMode[] = ["walk", "auto", "twowheeler"];

// ---------------------------------------------------------------- Route

/** Spacing of the points the air is read at along the route. */
export const SAMPLE_SPACING_M = 500;
/** Straight line → street distance when no road route is available. */
export const STRAIGHT_LINE_DETOUR = 1.3;
/** Average door-to-door speeds for straight-line estimates, km/h. */
export const SPEED_KMH: Readonly<Record<TripMode, number>> = { walk: 4.5, metro: 32, bus: 15, auto: 18, twowheeler: 22, car: 20 };
/** Waiting on the platform, added to every metro ride. */
export const METRO_WAIT_MIN = 5;
/** A road route's car time is stretched by this for a bus (stops, boarding). */
export const BUS_TIME_FACTOR = 1.4;

// ---------------------------------------------------------------- Evidence

/** High: a CPCB / DPCC station this close, read this recently. */
export const HIGH_EVIDENCE = { radiusKm: 2, maxAgeMin: 90 } as const;
/** Medium: a station this close, read this recently. Farther or older readings are Low. */
export const MEDIUM_EVIDENCE = { radiusKm: 5, maxAgeMin: 180 } as const;
/** At most this many nearby stations are blended into a point's value (inverse distance squared). */
export const MAX_STATIONS_PER_POINT = 4;
/** Closer than this, stations count as co-located (avoids 1/0 weights). */
export const MIN_STATION_DISTANCE_KM = 0.5;
/** A reading time this far in the future is a clock error, not a reading. */
export const MAX_CLOCK_SKEW_MIN = 15;

// ---------------------------------------------------------------- Actions

/** Mask: the trip's worst AQI is at least this (Poor, 201+) and some minutes are in the open. */
export const MASK_MIN_AQI = 201;
/** Open time shorter than this (rounded) does not count for the mask. */
export const MIN_OPEN_MINUTES = 1;
/** Enclosed mode: the trip's worst AQI is at least this and the mode is open. */
export const ENCLOSED_MIN_AQI = 201;
/** Enclosed mode needs a metro station this close to both ends. */
export const METRO_NEAR_KM = 1;
/** Leave later: the hours after the leave time that are tried, in order. */
export const LEAVE_LATER_HOURS: readonly number[] = [1, 2, 3];
/** Forecasts older than this give no timing advice. */
export const FORECAST_MAX_AGE_H = 12;
/** Leaving more than this far ahead uses the forecast for the leave hour instead of the latest readings. */
export const FORECAST_FROM_MIN = 60;
/** The forecast runs about a day ahead; later leave times are refused. */
export const MAX_LEAVE_AHEAD_H = 24;
/** What if: with the same AQI category, an option must save at least this many minutes outdoors to be called better. */
export const WHATIF_MIN_OPEN_SAVING_MIN = 5;
/** At most this many actions on the card. */
export const MAX_ACTIONS = 2;

// ---------------------------------------------------------------- Fog (IMD terms; check the exact limits before launch)

/** Visibility below this: fog. */
export const FOG_VISIBILITY_M = 500;
/** Visibility below this: dense fog. */
export const DENSE_FOG_VISIBILITY_M = 200;

// ---------------------------------------------------------------- School

/** School hours, IST (24 h clock), for the school-hours AQI. */
export const SCHOOL_HOURS_IST = { start: 8, end: 14 } as const;
/** School activity bands by school-hours AQI (upper bounds, inclusive). */
export const SCHOOL_BANDS = { ok: 100, limitAsthma: 200, hardIndoors: 300 } as const;

// ---------------------------------------------------------------- Input

/** Coordinates are rounded to about 100 m before they leave the device. */
export const MAX_COORD_DECIMALS = 3;
