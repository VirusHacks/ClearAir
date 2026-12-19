/**
 * The winter endpoints, independent of the server: GET /api/winter… (Next.js)
 * and GET /v1/winter… (Lambda) call these with their own loaders.
 *
 *   /winter?at=lat,lon   tonight's cold where you are, nearest shelters and warm places, helplines
 *   /winter/city         every district: tonight's cold, shelters, beds used last night
 *   /winter/shelters     every DUSIB shelter (unlocated ones marked)
 *
 * The cold is the forecast for the district containing the point: the point
 * itself never leaves ClearAir. Coordinates are never logged.
 */
import type { GeoPoint } from "../../types/api";
import type { ColdPoint, LiveSnapshot } from "../../types/live";
import { DELHI, inBox } from "../live-data/city";
import { MAX_COORD_DECIMALS } from "../plan/config";
import { COLD_TEXT, HELPLINES } from "./copy";
import { DISTRICTS, DISTRICT_SOURCE, districtAt } from "./districts";
import { coldLevel, freshCold, layersAdvice, type ColdLevel } from "./level";
import { nearestShelters, type Shelter, type ShelterData } from "./shelters";
import { nearestWarm, WARM_SOURCE, type WarmPlace } from "./warm";

export interface WinterDeps {
  now: Date;
  /** The latest Delhi snapshot; null or a rejection means no cold forecast. */
  snapshot: () => Promise<LiveSnapshot | null>;
  /** The latest shelter data; null when there has never been a copy. */
  shelters: () => Promise<ShelterData | null>;
  warm: readonly WarmPlace[];
  test?: { fixture: string; label: string };
  onError?: (stage: "snapshot" | "shelters", err: unknown) => void;
}

const bilingual = (f: (lang: "en" | "hi") => string) => ({ en: f("en"), hi: f("hi") });
const NEAREST = 5;
export const SHELTER_ATTRIBUTION = "Delhi Urban Shelter Improvement Board (DUSIB) occupancy report";

export interface ColdNow {
  basis: "forecast";
  source: "Open-Meteo";
  issuedAt: string;
  level: ColdLevel;
  nowC: number | null;
  feelsLikeC: number | null;
  windMs: number | null;
  minTonightC: number | null;
  layers: boolean;
}

/** The district's forecast for the current hour. Null without a usable forecast. */
export function coldFor(snapshot: LiveSnapshot | null, districtId: string, now: Date): ColdNow | null {
  const cold = freshCold(snapshot?.cold, now);
  const point: ColdPoint | undefined = cold?.points.find((p) => p.id === districtId);
  if (!cold || !point || !point.hourly.length) return null;
  const current = [...point.hourly].reverse().find((h) => Date.parse(h.time) <= now.getTime()) ?? point.hourly[0];
  if (current.tempC === null && point.minTonightC === null) return null;
  return {
    basis: "forecast",
    source: "Open-Meteo",
    issuedAt: cold.issuedAt,
    level: coldLevel(point.minTonightC, current.feelsLikeC),
    nowC: current.tempC,
    feelsLikeC: current.feelsLikeC,
    windMs: current.windMs,
    minTonightC: point.minTonightC,
    layers: layersAdvice(current.feelsLikeC),
  };
}

const COORD = new RegExp(`^(-?\\d{1,3}(?:\\.\\d{1,${MAX_COORD_DECIMALS}})?),(-?\\d{1,3}(?:\\.\\d{1,${MAX_COORD_DECIMALS}})?)$`);
function parseAt(raw: string | undefined): GeoPoint | string {
  if (!raw) return "at is required, as lat,lon";
  const m = COORD.exec(raw);
  if (!m) return `at must be lat,lon rounded to ${MAX_COORD_DECIMALS} decimal places (about 100 m)`;
  const p = { lat: Number(m[1]), lon: Number(m[2]) };
  return inBox(DELHI.bbox, p.lat, p.lon) ? p : "at is outside Delhi";
}

const lastNightText = (s: Shelter) =>
  bilingual((lang) => (s.lastNight ? COLD_TEXT.bedsLastNight(s.lastNight.used, s.capacity, s.lastNight.date, lang) : COLD_TEXT.noReport(lang)));
const ageHours = (data: ShelterData | null, now: Date) =>
  data ? Math.round(((now.getTime() - Date.parse(data.reportedAt)) / 3600_000) * 10) / 10 : null;

async function load(deps: WinterDeps) {
  const [snapshot, shelters] = await Promise.all([
    deps.snapshot().catch((err: unknown) => (deps.onError?.("snapshot", err), null)),
    deps.shelters().catch((err: unknown) => (deps.onError?.("shelters", err), null)),
  ]);
  return { snapshot, shelters };
}

export async function winterResponse(query: Readonly<Record<string, string | undefined>>, deps: WinterDeps) {
  const at = parseAt(query.at);
  if (typeof at === "string") return { status: 400 as const, body: { error: at } };
  const { snapshot, shelters } = await load(deps);
  const district = districtAt(at);
  const cold = coldFor(snapshot, district.id, deps.now);
  const level = cold?.level ?? "unknown";
  const body = {
    version: 1 as const,
    generatedAt: deps.now.toISOString(),
    district: { id: district.id, name: district.name },
    cold,
    text: {
      level: bilingual((lang) => COLD_TEXT.level(level, lang)),
      layers: cold?.layers ? bilingual(COLD_TEXT.layers) : null,
      callFirst: bilingual(COLD_TEXT.callFirst),
      publicPlace: bilingual(COLD_TEXT.publicPlace),
      source: bilingual(COLD_TEXT.source),
    },
    shelters: shelters ? nearestShelters(at, shelters, NEAREST, deps.now).map((s) => ({ ...s, lastNightText: lastNightText(s) })) : [],
    sheltersReportedAt: shelters?.reportedAt ?? null,
    sheltersAgeHours: ageHours(shelters, deps.now),
    warmPlaces: nearestWarm(at, deps.warm, NEAREST),
    helplines: HELPLINES,
    sources: [
      { label: "Cold forecast", attribution: "Open-Meteo (CC BY 4.0)" },
      { label: "Night shelters", attribution: SHELTER_ATTRIBUTION },
      { label: "Warm places and districts", attribution: WARM_SOURCE.attribution },
    ],
    ...(deps.test ? { test: deps.test } : {}),
  };
  return { status: 200 as const, body };
}
export type WinterAnswer = Extract<Awaited<ReturnType<typeof winterResponse>>, { status: 200 }>["body"];

export async function cityWinterResponse(deps: WinterDeps) {
  const { snapshot, shelters } = await load(deps);
  const list = shelters?.shelters ?? [];
  return {
    version: 1 as const,
    generatedAt: deps.now.toISOString(),
    districts: DISTRICTS.map((d) => {
      const mine = list.filter((s) => s.district === d.id);
      const cold = coldFor(snapshot, d.id, deps.now);
      return {
        id: d.id,
        name: d.name,
        centroid: d.centroid,
        cold: cold && { level: cold.level, minTonightC: cold.minTonightC, feelsLikeC: cold.feelsLikeC },
        levelText: bilingual((lang) => COLD_TEXT.level(cold?.level ?? "unknown", lang)),
        shelters: mine.length,
        capacity: mine.reduce((n, s) => n + s.capacity, 0),
        usedLastNight: mine.reduce((n, s) => n + (s.lastNight?.used ?? 0), 0),
      };
    }),
    unlocatedShelters: list.filter((s) => !s.location).length,
    sheltersReportedAt: shelters?.reportedAt ?? null,
    sheltersAgeHours: ageHours(shelters, deps.now),
    coldIssuedAt: snapshot?.cold?.issuedAt ?? null,
    attribution: DISTRICT_SOURCE.attribution,
    ...(deps.test ? { test: deps.test } : {}),
  };
}

export async function sheltersResponse(deps: WinterDeps) {
  const { shelters } = await load(deps);
  return {
    version: 1 as const,
    reportedAt: shelters?.reportedAt ?? null,
    fetchedAt: shelters?.fetchedAt ?? null,
    ageHours: ageHours(shelters, deps.now),
    shelters: (shelters?.shelters ?? []).map((s) => ({ ...s, lastNightText: lastNightText(s) })),
    attribution: SHELTER_ATTRIBUTION,
    ...(deps.test ? { test: deps.test } : {}),
  };
}
