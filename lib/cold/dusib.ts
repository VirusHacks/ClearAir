/**
 * DUSIB's public night-shelter occupancy report (delhishelterboard.in), read
 * from its one index page, plus a shelter's map point from its detail page.
 *
 * The page carries names and phone numbers of caretakers and officials in
 * hidden popups. They are cut out before anything is read, so nothing
 * personal can reach a response, a log or a file.
 */
import type { GeoPoint } from "../../types/api";
import type { FetchFn } from "../live-data/http";

export const DUSIB_INDEX_URL = "https://www.delhishelterboard.in/occupancy-report/";
export const dusibDetailUrl = (nsid: number) => `https://www.delhishelterboard.in/occupancy-report/ns-detail.php?nsid=${nsid}`;
/** Generic, and the same for every request: one page a day. */
export const DUSIB_USER_AGENT = "ClearAir/1.0 (night shelter information; daily)";

export type ShelterSection = "building" | "porta-cabin" | "special-drive" | "temporary" | "tent" | "summer" | "other";

export interface ShelterReport {
  /** When DUSIB last updated the report (from its own heading). */
  reportedAt: string;
  /** The seven report dates, oldest first, as YYYY-MM-DD in IST. */
  dates: string[];
  shelters: {
    nsid: number;
    code: string;
    name: string;
    section: ShelterSection;
    capacity: number;
    /** Day and night counts per report date; null when not reported. */
    nights: { date: string; day: number | null; night: number | null }[];
  }[];
}

export class DusibFormatError extends Error {
  constructor(what: string) {
    super(`DUSIB report layout not recognised: ${what}`);
    this.name = "DusibFormatError";
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const count = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);

function section(name: string): ShelterSection {
  const n = name.toLowerCase();
  if (n.includes("summer")) return "summer";
  if (n.includes("rcc")) return "building";
  if (n.includes("porta")) return "porta-cabin";
  if (n.includes("special")) return "special-drive";
  if (n.includes("temporary")) return "temporary";
  if (n.includes("tent")) return "tent";
  return "other";
}

export function parseOccupancyReport(html: string): ShelterReport {
  const updated = /Report Last Updated on\s+\w+,\s*(\d{1,2}) (\w{3}),?\s*(\d{4}) at (\d{1,2}):(\d{2}):(\d{2}) (am|pm)/i.exec(html);
  if (!updated) throw new DusibFormatError("no report time");
  const [, d, mon, y, hh, mm, ss, ap] = updated;
  const month = MONTHS.indexOf(mon.toLowerCase());
  const hour = (Number(hh) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0);
  const reportedAt = new Date(Date.UTC(Number(y), month, Number(d), hour, Number(mm), Number(ss)) - 5.5 * 3600_000).toISOString();

  const dates = [...new Set([...html.matchAll(/<td colspan="2">(\d{2})\/(\d{2})\/(\d{4})<\/td>/g)].map(([, dd, mo, yy]) => `${yy}-${mo}-${dd}`))].slice(0, 7);
  if (dates.length === 0) throw new DusibFormatError("no report dates");

  // Replace each personal-contact popup with only its shelter id.
  const clean = html.replace(/<div id="sp\d+"[\s\S]*?ns-detail\.php\?nsid=(\d+)[\s\S]*?<\/div>\s*<\/div>/g, "<!--nsid:$1-->");
  const shelters: ShelterReport["shelters"] = [];
  let current: ShelterSection = "other";
  for (const m of clean.matchAll(/<td colspan="18">([^<]+)<\/td>|<tr style="background:#[0-9A-Fa-f]{6}"><td style="color:#ababab">([\s\S]*?)<\/tr>/g)) {
    if (m[1]) {
      current = section(m[1]);
      continue;
    }
    const cells = [...`<td>${m[2]}`.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
    const nsid = /<!--nsid:(\d+)-->/.exec(cells[2] ?? "");
    const values = cells.slice(4).map((c) => count(text(c)));
    if (!nsid || cells.length < 4 + dates.length * 2) throw new DusibFormatError("unexpected shelter row");
    shelters.push({
      nsid: Number(nsid[1]),
      code: text(cells[1]),
      name: text(cells[2].replace(/<!--nsid:\d+-->/, "")),
      section: current,
      capacity: count(text(cells[3])) ?? 0,
      nights: dates.map((date, i) => ({ date, day: values[2 * i] ?? null, night: values[2 * i + 1] ?? null })),
    });
  }
  if (shelters.length === 0) throw new DusibFormatError("no shelters");
  return { reportedAt, dates, shelters };
}

/** The shelter's map point. DUSIB's page swaps the variable names, so pick by Delhi's value ranges. */
export function parseDetailLocation(html: string): GeoPoint | null {
  const values = [...html.matchAll(/var\s+(?:lat|lng)\s*=\s*(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const lat = values.find((v) => v >= 28 && v <= 29.1);
  const lon = values.find((v) => v >= 76.7 && v <= 77.6);
  if (lat === undefined || lon === undefined) return null;
  return { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 };
}

/** One polite request for the whole report. */
export async function fetchShelterReport(fetchFn: FetchFn): Promise<ShelterReport> {
  const res = await fetchFn(DUSIB_INDEX_URL, { headers: { "user-agent": DUSIB_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`DUSIB HTTP ${res.status}`);
  return parseOccupancyReport(await res.text());
}
