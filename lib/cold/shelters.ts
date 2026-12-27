/**
 * DUSIB shelters as ClearAir shows them: last night's use with its date, who
 * they're for, and a district and map point only when DUSIB's own map gives
 * one we trust. An unlocated shelter is listed, never pinned or given a distance.
 */
import type { GeoPoint } from "../../types/api";
import { WINTER_SEASON } from "./config";
import { districtAt } from "./districts";
import type { ShelterReport, ShelterSection } from "./dusib";

export type ShelterFor = "men" | "women" | "family" | "children" | "general";

export interface Shelter {
  nsid: number;
  code: string;
  name: string;
  section: ShelterSection;
  capacity: number;
  for: ShelterFor;
  district: string | null;
  location: GeoPoint | null;
  lastNight: { date: string; used: number } | null;
}

export interface ShelterData {
  /** DUSIB's own update time. */
  reportedAt: string;
  /** When ClearAir read the report. */
  fetchedAt: string;
  shelters: Shelter[];
}

export function shelterFor(name: string): ShelterFor {
  const n = name.toLowerCase();
  if (/\b(women|woman|mahila|female)\b/.test(n)) return "women";
  if (/\bfamil(y|ies)\b/.test(n)) return "family";
  if (/\b(child|children|bal|boys|girls)\b/.test(n)) return "children";
  if (/\bmen\b|\(men\)/.test(n)) return "men";
  return "general";
}

export function mergeShelters(report: ShelterReport, locations: Record<number, GeoPoint | null>, fetchedAt: string): ShelterData {
  return {
    reportedAt: report.reportedAt,
    fetchedAt,
    shelters: report.shelters.map((s) => {
      const reported = [...s.nights].reverse().find((n) => n.night !== null);
      const location = locations[s.nsid] ?? null;
      return {
        nsid: s.nsid,
        code: s.code,
        name: s.name,
        section: s.section,
        capacity: s.capacity,
        for: shelterFor(s.name),
        district: location ? districtAt(location).id : null,
        location,
        lastNight: reported ? { date: reported.date, used: reported.night! } : null,
      };
    }),
  };
}

/** Fills shelters that have no point from `locations` (a pin approved after the copy was saved). Never moves a pin. */
export function withLocations(data: ShelterData, locations: Record<number, GeoPoint | null>): ShelterData {
  if (!data.shelters.some((s) => !s.location && locations[s.nsid])) return data;
  return {
    ...data,
    shelters: data.shelters.map((s) => {
      const point = !s.location ? locations[s.nsid] : null;
      return point ? { ...s, location: point, district: districtAt(point).id } : s;
    }),
  };
}

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Between 1 Nov and 15 Mar (IST) summer shelters are not offered. */
export function inWinter(now: Date): boolean {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  const md = (ist.getUTCMonth() + 1) * 100 + ist.getUTCDate();
  const [fm, fd] = WINTER_SEASON.from;
  const [tm, td] = WINTER_SEASON.to;
  return md >= fm * 100 + fd || md <= tm * 100 + td;
}

export function nearestShelters(p: GeoPoint, data: ShelterData, n: number, now: Date): (Shelter & { distanceKm: number })[] {
  const winter = inWinter(now);
  return data.shelters
    .filter((s): s is Shelter & { location: GeoPoint } => !!s.location && !(winter && s.section === "summer"))
    .map((s) => ({ ...s, distanceKm: Math.round(distanceKm(p, s.location) * 10) / 10 }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, n);
}
