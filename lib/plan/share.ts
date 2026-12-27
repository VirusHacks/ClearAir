/**
 * A plain-text summary someone can send to a relative. Composed on the device and
 * shown in full before anything is shared. It names only public catalogue places,
 * never a device location, a saved place's private label, a pin, coordinates or a link.
 */
import type { GeoPoint } from "../../types/api";
import type { Lang } from "../cold/copy";
import { planCopy } from "./copy";
import { catalogue, same } from "./places";
import type { TripAnswer } from "./types";

const publicName = (point: GeoPoint | null) => catalogue.find((p) => same(p.point, point))?.name ?? null;

export function shareText(a: TripAnswer, ends: { from: GeoPoint | null; to: GeoPoint | null; gps?: boolean; leaveAt?: string | null; saved?: GeoPoint[] }, lang: Lang = "en"): string {
  const { MODE_NAMES, PHONE, SHARE, TRUST, delhiTime, fogValue, forecastSource, leaveLabel, MAP_TEXT, readingAge, schoolWindow, answerText, placeTitle } = planCopy(lang);
  const text = answerText(a);
  // A saved place (Home, School…) stays private even on a public landmark: its name would say where it is.
  const named = (point: GeoPoint | null) => (ends.saved?.some((p) => same(p, point)) ? null : publicName(point));
  const title = (point: GeoPoint | null) => { const name = named(point); return name && placeTitle(name); };
  const from = (!ends.gps && title(ends.from)) || SHARE.start;
  const to = title(ends.to) || SHARE.end;
  // The plan's own setting: "Leave now" stays "Leave now", not the minute it was checked.
  const leave = leaveLabel(a.trip.leaveAdjusted ? null : (ends.leaveAt ?? null), a.generatedAt);
  const source = (name: string, issued: string | null) => forecastSource(a.test ? PHONE.test : name, issued, a.generatedAt);
  const age = a.evidence.oldestReadingMin;
  const basis =
    a.air.basis === "forecast"
      ? `${PHONE.airForecast} · ${source(MAP_TEXT.airSource, a.air.forecastIssuedAt)}`
      : `${MAP_TEXT.stationSource} · ${age == null ? MAP_TEXT.unknownAge : readingAge(age)}`;
  const air = a.air.worst ? `${text.headline} (AQI ${a.air.worst.aqi}; ${basis})` : text.headline;
  const fog = a.fog.minVisibilityM == null ? text.fog : `${text.fog}${lang === "hi" ? "।" : "."} ${fogValue(a.fog.minVisibilityM)}, ${source(MAP_TEXT.fogSource, a.fog.issuedAt)}`;
  const lines = [
    SHARE.heading(delhiTime(a.generatedAt)),
    a.test?.label,
    SHARE.trip(from, to, MODE_NAMES[a.trip.mode], leave),
    "",
    a.school ? SHARE.onTheWay : null,
    air,
    ...text.actions.slice(0, 2).map((action) => `• ${action}`),
    fog,
    SHARE.evidence(TRUST[a.evidence.level], text.evidence),
  ];
  if (text.school) {
    lines.push("", `${SHARE.atSchool} · ${schoolWindow(a.generatedAt)}`, text.school.text, text.school.note, SHARE.schoolNote);
  }
  lines.push("", SHARE.footer);
  return lines.filter((line) => line != null).join("\n");
}
