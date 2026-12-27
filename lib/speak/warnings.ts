/**
 * The warnings ClearAir reads aloud, in English or Hindi. Fixed sentences only:
 * no AI writes them, and every number comes from the forecast or the planner.
 * The text is written to be heard ("4 degrees", not "4°C") and is also shown
 * as the caption, so it matches what the person hears.
 */
import { COLD_TEXT, DISTRICT_HI, type Lang } from "../cold/copy";
import type { ColdNow } from "../cold/handler";
import { coldText, MODE_HI } from "../ask/facts";
import { clock, MODE_NAMES } from "../plan/copy";
import type { TripAnswer } from "../plan/types";

/** Longer than any warning these templates make: a guard, not a target. */
export const SPEAK_MAX_TEXT_CHARS = 700;

function sentence(text: string | null | undefined, lang: Lang): string {
  const t = (text ?? "").trim();
  if (!t) return "";
  return /[.!?।]$/.test(t) ? t : t + (lang === "hi" ? "।" : ".");
}
const join = (parts: (string | null | undefined)[], lang: Lang) => parts.map((p) => sentence(p, lang)).filter(Boolean).join(" ");

/** A rounded temperature, said aloud: "minus 2 degrees" / "माइनस 2 डिग्री". */
export function degrees(c: number, lang: Lang): string {
  const n = Math.round(c);
  const abs = Math.abs(n);
  if (lang === "hi") return `${n < 0 ? "माइनस " : ""}${abs} डिग्री`;
  return `${n < 0 ? "minus " : ""}${abs} ${abs === 1 ? "degree" : "degrees"}`;
}

const finite = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);

/** Tonight's cold in a district, always ending with the shelter helpline. */
export function coldWarning(cold: ColdNow | null, district: { id: string; name: string }, lang: Lang): string {
  const name = lang === "hi" ? DISTRICT_HI[district.id] ?? district.name : district.name;
  const level = COLD_TEXT.level(cold?.level ?? "unknown", lang);
  const helpline = lang === "hi" ? "रैन बसेरे के लिए, जाने से पहले 14461 पर फ़ोन करें" : "For a night shelter, call 14461 before going";
  if (!cold) return join([`${name}: ${level}`, helpline], lang);
  const low = finite(cold.minTonightC)
    ? lang === "hi" ? `आज रात न्यूनतम तापमान लगभग ${degrees(cold.minTonightC, lang)}` : `Tonight's low is about ${degrees(cold.minTonightC, lang)}`
    : null;
  const feels = finite(cold.feelsLikeC)
    ? lang === "hi" ? `अभी तापमान ${degrees(cold.feelsLikeC, lang)} जैसा महसूस हो रहा है` : `It feels like ${degrees(cold.feelsLikeC, lang)} now`
    : null;
  return join([`${name}: ${level}`, low, feels, cold.layers ? COLD_TEXT.layers(lang) : null, helpline], lang);
}

/** The trip answer's headline, first action, fog and cold, each in one language only. */
export function tripWarning(a: TripAnswer, lang: Lang): string {
  const g = lang === "hi" && a.hi
    ? { title: a.hi.school?.text ?? a.hi.headline, actions: a.hi.school ? [] : a.hi.actions, fog: a.hi.fog }
    : a.glance ?? { title: a.headline, actions: a.actions.map((x) => x.text), fog: a.fog.text };
  const now = a.trip.leaveAdjusted || Date.parse(a.trip.leaveAt) - Date.parse(a.generatedAt) < 3 * 60_000;
  const at = clock(new Date(a.trip.leaveAt), lang);
  // A Hindi forecast headline already says its hour.
  const said = !now && lang === "hi" && g.title.includes(at);
  const when = now ? (lang === "hi" ? "अभी" : "leaving now") : lang === "hi" ? at : `leaving at ${at}`;
  const walk = a.trip.mode === "walk";
  const frame = lang === "hi"
    ? `${MODE_HI[a.trip.mode]}${walk ? "" : " से"} आपकी यात्रा${said ? "" : `, ${when}`}: ${g.title}`
    : `Your trip ${walk ? "on foot" : `by ${MODE_NAMES[a.trip.mode].toLowerCase()}`}, ${when}: ${g.title}`;
  return join([frame, g.actions[0], g.fog, a.cold && coldText(a.cold, lang)], lang);
}
