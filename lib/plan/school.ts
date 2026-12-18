/**
 * The school activity rule (docs/EXPERIENCE.md), by school-hours AQI:
 * up to 100 OK; 101–200 OK, keep hard exercise short for children with
 * asthma; 201–300 hard exercise indoors; 301+ outdoor activity indoors.
 * Delhi's GRAP orders override these when in force.
 */
import { SCHOOL_BANDS, SCHOOL_HOURS_IST } from "./config";
import type { SchoolActivity } from "./types";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const IST_OFFSET = 5.5 * HOUR;

export function schoolActivity(aqi: number): SchoolActivity {
  if (aqi <= SCHOOL_BANDS.ok) return "ok";
  if (aqi <= SCHOOL_BANDS.limitAsthma) return "ok-limit-asthma";
  if (aqi <= SCHOOL_BANDS.hardIndoors) return "hard-indoors";
  return "all-indoors";
}

/**
 * The start of each school hour (IST) not yet over at `now`: today's, or
 * tomorrow's once today's are all over.
 */
export function schoolHours(now: Date): Date[] {
  const istMidnight = Math.floor((now.getTime() + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
  const day = (midnight: number) =>
    Array.from({ length: SCHOOL_HOURS_IST.end - SCHOOL_HOURS_IST.start }, (_, i) => new Date(midnight + (SCHOOL_HOURS_IST.start + i) * HOUR));
  const today = day(istMidnight).filter((h) => h.getTime() + HOUR > now.getTime());
  return today.length > 0 ? today : day(istMidnight + DAY);
}
