/**
 * One trip in, one answer out: the air on the trip, at most two actions, fog
 * safety, how sure, and the reasons (docs/EXPERIENCE.md). Pure: the snapshot,
 * the metro stations and any road route are passed in, so /api/trip
 * (Next.js) and /v1/trip (AWS) give the same answer for the same inputs.
 */
import { getAqiCategory } from "../aqi";
import { distanceKm } from "../geo";
import type { GeoPoint } from "../../types/api";
import type { LiveSnapshot } from "../../types/live";
import { chooseActions, findLeaveLater, metroBothEnds, type LeaveLater } from "./actions";
import { ENCLOSED_MIN_AQI, FORECAST_FROM_MIN, FORECAST_MAX_AGE_H, LEAVE_LATER_HOURS, MASK_MIN_AQI, OPEN_MODES, SCHOOL_HOURS_IST, type TripMode } from "./config";
import type { Lang } from "../cold/copy";
import { SOURCE_TEXT, actionText, evidenceText, fogText, headline, planCopy, schoolHeading, schoolText } from "./copy";
import { fogLevelFor, fogOnTrip } from "./fog";
import { forecastFactor, pointAir, scaleAir } from "./point";
import { buildLegs } from "./route";
import { schoolActivity, schoolHours } from "./school";
import { openMinutes, sampleLegs, summarize, type TimedPoint } from "./trip-air";
import { tripCold } from "../cold/trip";
import { ADVICE_LEVELS, type TimelineHour, type AqiSummary, type MetroStation, type PointAir, type RoutedPath, type SchoolAnswer, type TripAnswer, type TripText, type UsedStation } from "./types";

export interface PlanInput {
  from: GeoPoint;
  to: GeoPoint;
  mode: TripMode;
  /** Null: leave now. */
  leaveAt: Date | null;
  now: Date;
  /** Null when no live data could be loaded. */
  snapshot: LiveSnapshot | null;
  metro: readonly MetroStation[];
  /** A road route for road modes (Amazon Location); straight line without it. */
  road?: RoutedPath | null;
  /** "school": also answer outdoor PE for the destination. */
  purpose?: "school";
}

const HOUR = 3600_000;
const IST_OFFSET = 5.5 * HOUR;
/** The "later today" slider always has at least this many forecast hours, even late at night. */
const MIN_TIMELINE_HOURS = 3;
const round1 = (v: number) => Math.round(v * 10) / 10;
const round4 = (v: number) => Math.round(v * 1e4) / 1e4;
const summary = (aqi: number): AqiSummary => ({ aqi, category: getAqiCategory(aqi) });

function forecastIsFresh(snapshot: LiveSnapshot | null, now: Date): boolean {
  if (!snapshot) return false;
  const age = now.getTime() - Date.parse(snapshot.generatedAt);
  return Number.isFinite(age) && age <= FORECAST_MAX_AGE_H * HOUR;
}

/** The air at each point at `time` (null: the latest readings). No usable forecast makes a point Unavailable. */
function airAt(points: readonly TimedPoint[], base: readonly PointAir[], snapshot: LiveSnapshot | null, time: Date | null, fresh: boolean): PointAir[] {
  if (time === null) return [...base];
  return base.map((b, i) => {
    if (b.aqi === null) return b;
    const f = fresh ? forecastFactor(points[i].at, snapshot, time) : null;
    return f === null ? { ...b, evidence: "unavailable", aqi: null, pm25: null, pm10: null } : scaleAir(b, f);
  });
}

function usedStations(air: readonly PointAir[]): UsedStation[] {
  const byId = new Map<string, UsedStation>();
  air.forEach((a) => {
    for (const s of a.stations) {
      const seen = byId.get(s.id);
      if (!seen || s.distanceKm < seen.distanceKm) byId.set(s.id, s);
    }
  });
  return [...byId.values()].sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Now, then the start of each forecast hour until midnight in India (at least MIN_TIMELINE_HOURS of them). */
function timelineTimes(now: Date): Date[] {
  const midnight = Math.floor((now.getTime() + IST_OFFSET) / (24 * HOUR)) * 24 * HOUR - IST_OFFSET + 24 * HOUR;
  const out = [now];
  for (let t = Math.floor(now.getTime() / HOUR) * HOUR + HOUR; t < midnight || out.length <= MIN_TIMELINE_HOURS; t += HOUR) out.push(new Date(t));
  return out;
}

function timeline(points: readonly TimedPoint[], base: readonly PointAir[], input: PlanInput, fresh: boolean): TimelineHour[] {
  const { snapshot, now } = input;
  return timelineTimes(now).map((time, k) => {
    const air = k === 0 ? [...base] : airAt(points, base, snapshot, time, fresh);
    const trip = summarize(points.map((p, i) => ({ ...p, air: air[i] })));
    let pm25: number | null = null;
    if (trip.worst !== null) {
      let w = 0;
      let sum = 0;
      air.forEach((a, i) => {
        if (a.pm25 === null) return;
        const m = Math.max(points[i].minutes, 1e-6);
        w += m;
        sum += a.pm25 * m;
      });
      pm25 = w > 0 ? Math.round((sum / w) * 10) / 10 : null;
    }
    // One visibility series for the whole area; a stale or missing forecast is "unknown", never clear.
    const fog = fogOnTrip(snapshot?.fog, time, time, now);
    return {
      time: time.toISOString(),
      basis: k === 0 ? "now" : "forecast",
      samples: air.map((a) => ({ aqi: a.aqi, pm25: a.pm25 })),
      worst: trip.worst === null ? null : summary(trip.worst),
      pm25,
      visibilityM: fog.minVisibilityM,
      fogLevel: fog.minVisibilityM === null ? "unknown" : fogLevelFor(fog.minVisibilityM),
    };
  });
}

function school(input: PlanInput, fresh: boolean): Omit<SchoolAnswer, "text" | "note"> {
  const base = pointAir(input.to, input.snapshot, input.now);
  const hours = schoolHours(input.now);
  let worst: number | null = base.aqi === null ? null : 0;
  for (const h of hours) {
    if (worst === null) break;
    const current = h.getTime() <= input.now.getTime() && input.now.getTime() < h.getTime() + HOUR;
    const f = current ? 1 : fresh ? forecastFactor(input.to, input.snapshot, h) : null;
    const v = f === null ? null : scaleAir(base, f).aqi;
    worst = v === null ? null : Math.max(worst, v);
  }
  const activity = worst === null ? null : schoolActivity(worst);
  return { activity, aqi: worst, hoursIst: { ...SCHOOL_HOURS_IST } };
}

export function planTrip(input: PlanInput): TripAnswer {
  const { now, snapshot, mode, from, to } = input;
  const requested = input.leaveAt ?? now;
  const leaveAdjusted = requested.getTime() < now.getTime() - 60_000;
  const leave = requested.getTime() < now.getTime() ? now : requested;
  const forecastFor = leave.getTime() - now.getTime() > FORECAST_FROM_MIN * 60_000 ? leave : null;
  const fresh = forecastIsFresh(snapshot, now);

  // Route and air.
  const { legs, route } = buildLegs({ from, to, mode, metro: input.metro, road: input.road });
  const points = sampleLegs(legs);
  const base = points.map((p) => pointAir(p.at, snapshot, now));
  const atLeave = airAt(points, base, snapshot, forecastFor, fresh);
  const trip = summarize(points.map((p, i) => ({ ...p, air: atLeave[i] })));
  const totalMinutes = legs.reduce((a, l) => a + l.minutes, 0);
  const open = openMinutes(legs);
  const advice = ADVICE_LEVELS.includes(trip.evidence) && trip.worst !== null;

  // Actions.
  let leaveLater: LeaveLater | null = null;
  if (advice) {
    const later = LEAVE_LATER_HOURS.map((hours) => {
      const at = new Date(leave.getTime() + hours * HOUR);
      const air = airAt(points, base, snapshot, at, fresh);
      return { hours, at, worst: summarize(points.map((p, i) => ({ ...p, air: air[i] }))).worst };
    });
    leaveLater = findLeaveLater({ nowWorst: trip.worst!, later, forecastIssuedAt: snapshot?.generatedAt ?? null, now });
  }
  const metroEnds = metroBothEnds(from, to, input.metro);
  const planned = chooseActions({ advice, worst: trip.worst, openMinutes: open, mode, metroEnds, leaveLater });
  const metroRide = legs.some((l) => l.mode === "metro");

  // Fog: the forecast over the trip window, never mixed into the air.
  const fogResult = fogOnTrip(snapshot?.fog, leave, new Date(leave.getTime() + totalMinutes * 60_000), now);

  // Evidence.
  const stations = usedStations(base);
  const oldest = stations.length ? Math.max(...stations.map((s) => s.ageMin)) : null;

  // Every sentence, in English and Hindi, from the same values.
  const schoolDay = input.purpose === "school" ? school(input, fresh) : null;
  const reasonsIn = (lang: Lang): string[] => {
    const R = planCopy(lang).reasons;
    const reasons: string[] = [];
    if (leaveAdjusted) reasons.push(R.leaveAdjusted);
    if (distanceKm(from, to) === 0) reasons.push(R.samePlace);
    if (mode === "metro" && !metroRide) reasons.push(R.metroWalkOnly);
    if (!snapshot) reasons.push(R.dataUnavailable);
    if (advice) {
      const worst = summary(trip.worst!);
      reasons.push(R.air(worst, summary(trip.average!), totalMinutes, trip.evidence, forecastFor), R.open(open, totalMinutes));
      const has = (k: string) => planned.some((a) => a.kind === k);
      if (has("mask")) reasons.push(R.maskGiven);
      else if (Math.round(open) < 1) reasons.push(R.maskEnclosed);
      else if (worst.aqi < MASK_MIN_AQI) reasons.push(R.maskBelowPoor);
      if (worst.aqi >= ENCLOSED_MIN_AQI) {
        if (has("enclosed")) reasons.push(R.enclosedGiven);
        else if (!OPEN_MODES.includes(mode)) reasons.push(R.enclosedAlready);
        else if (!metroEnds) reasons.push(R.enclosedNoStations);
      }
      if (!fresh) reasons.push(R.leaveLaterOldForecast);
      else if (leaveLater) reasons.push(R.leaveLaterGiven(leaveLater.hoursLater, leaveLater.aqi, getAqiCategory(leaveLater.aqi)));
      else reasons.push(R.leaveLaterNone);
    } else if (snapshot) {
      reasons.push(R.noAdvice(trip.evidence));
    }
    if (trip.estimate) reasons.push(R.estimate(trip.estimate.aqi, getAqiCategory(trip.estimate.aqi), trip.estimate.basis));
    reasons.push(R.fog(fogResult), R.fogSeparate, R.route(route));
    return reasons;
  };
  const worst = trip.worst === null ? null : summary(trip.worst);
  const textIn = (lang: Lang): TripText => ({
    headline: headline(worst, forecastFor, lang),
    actions: planned.map((a) => actionText(a, { metroRide }, lang)),
    fog: fogText(fogResult, lang),
    evidence: evidenceText(trip.evidence, stations.length, oldest, !snapshot, lang),
    reasons: reasonsIn(lang),
    school: schoolDay && { text: schoolHeading(schoolText(schoolDay.activity, lang), now.toISOString(), lang), note: planCopy(lang).SCHOOL_NOTE },
  });
  const text = textIn("en");

  // Sources.
  const sources = (snapshot?.sources ?? []).filter((s) => s.ok).map((s) => ({ label: s.label, attribution: s.attribution }));
  sources.push({ label: SOURCE_TEXT.metro, attribution: SOURCE_TEXT.osm });
  if (route === "amazon-location") sources.push({ label: SOURCE_TEXT.route, attribution: SOURCE_TEXT.routeAttribution });

  return {
    version: 1,
    generatedAt: now.toISOString(),
    trip: {
      from,
      to,
      mode,
      leaveAt: leave.toISOString(),
      leaveAdjusted,
      distanceKm: round1(legs.reduce((a, l) => a + l.distanceKm, 0)),
      minutes: Math.round(totalMinutes),
      openMinutes: Math.round(open),
      route,
      legs: legs.map((l) => ({
        mode: l.mode,
        open: l.open,
        distanceKm: round1(l.distanceKm),
        minutes: Math.round(l.minutes),
        ...(l.fromStation ? { fromStation: l.fromStation } : {}),
        ...(l.toStation ? { toStation: l.toStation } : {}),
      })),
    },
    headline: text.headline,
    air: {
      basis: forecastFor ? "forecast" : "now",
      forecastIssuedAt: snapshot?.generatedAt ?? null,
      forecastFor: forecastFor?.toISOString() ?? null,
      worst,
      average: trip.average === null ? null : summary(trip.average),
      estimate: trip.estimate ? { ...summary(trip.estimate.aqi), basis: trip.estimate.basis } : null,
    },
    actions: planned.map((a, i) => ({ kind: a.kind, text: text.actions[i] })),
    fog: { ...fogResult, text: text.fog },
    evidence: { level: trip.evidence, text: text.evidence, stationCount: stations.length, oldestReadingMin: oldest },
    school: schoolDay && { ...schoolDay, ...text.school! },
    // A separate forecast: it never changes the air, the actions or the fog above.
    cold: tripCold(snapshot?.cold, from, to, leave, totalMinutes, open, now),
    reasons: text.reasons,
    hi: textIn("hi"),
    samples: points.map((p, i) => ({ lat: round4(p.at.lat), lon: round4(p.at.lon), aqi: atLeave[i].aqi, pm25: atLeave[i].pm25, evidence: atLeave[i].evidence })),
    timeline: timeline(points, base, input, fresh),
    stations,
    sources,
  };
}
