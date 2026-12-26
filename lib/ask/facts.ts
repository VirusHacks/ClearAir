/**
 * ClearAir's answer → the only facts the model may say, plus a fixed reply in
 * English or Hindi built from the same facts. The fixed reply is what the
 * person hears whenever the model is unavailable or its wording fails a check.
 */
import { winterCopy, type Lang } from "../cold/copy";
import type { WinterAnswer } from "../cold/handler";
import { clock, glanceText, MODE_NAMES } from "../plan/copy";
import type { TripMode } from "../plan/config";
import type { TripAnswer } from "../plan/types";
import { ASK_SHELTERS_IN_REPLY } from "./config";
import type { AskIntentKind, AskLang, AskPlace, AskReason } from "./types";

export type Facts = Record<string, unknown>;

const MODE_HI: Record<TripMode, string> = { walk: "पैदल", metro: "मेट्रो", bus: "बस", auto: "ऑटो", twowheeler: "दोपहिया", car: "कार" };

/** Ends a sentence once, in the right script. */
function sentence(text: string | null | undefined, lang: AskLang): string {
  const t = (text ?? "").trim();
  if (!t) return "";
  return /[.!?।]$/.test(t) ? t : t + (lang === "hi" ? "।" : ".");
}
const join = (parts: string[], lang: AskLang) => parts.map((p) => sentence(p, lang)).filter(Boolean).join(" ");

const placeName = (p: AskPlace, lang: AskLang) => (p.kind === "you" ? (lang === "hi" ? "आपकी जगह" : "your location") : p.name);
const round = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null);
const celsius = (n: number | null | undefined) => (round(n) === null ? null : `${round(n)}°C`);

// ------------------------------------------------------------------ Trip

export function tripFacts(a: TripAnswer, from: AskPlace, to: AskPlace, lang: AskLang): Facts {
  const g = a.glance ?? glanceText(a);
  const leaveMin = (Date.parse(a.trip.leaveAt) - Date.parse(a.generatedAt)) / 60_000;
  return {
    from: placeName(from, lang),
    to: to.name,
    mode: MODE_NAMES[a.trip.mode],
    leave: a.trip.leaveAdjusted || leaveMin < 3 ? "now" : clock(new Date(a.trip.leaveAt)),
    air: g.title,
    actions: g.actions,
    fog: g.fog || null,
    trip_minutes: Math.round(a.trip.minutes),
    minutes_in_open_air: Math.round(a.trip.openMinutes),
    cold: a.cold?.text ?? null,
    // The evidence line ("Based on 7 stations…") stays on the trip card: read aloud,
    // monitoring stations were mistaken for metro stops.
    ...(a.test ? { test_data: a.test.label } : {}),
  };
}

export function tripReply(f: Facts, mode: TripMode, lang: AskLang): string {
  const actions = (f.actions as string[]).slice(0, 1);
  if (lang === "hi") {
    const when = f.leave === "now" ? "अभी" : String(f.leave);
    return join([`${f.from} से ${f.to}, ${MODE_HI[mode]}, ${when}: ${f.air}`, ...actions, String(f.fog ?? "")], lang);
  }
  const when = f.leave === "now" ? "leaving now" : `leaving at ${f.leave}`;
  return join([`${f.from} to ${f.to} by ${String(f.mode).toLowerCase()}, ${when}: ${f.air}`, ...actions, String(f.fog ?? "")], lang);
}

// ------------------------------------------------------------------ Winter

export function winterFacts(a: WinterAnswer, intent: AskIntentKind, near: AskPlace, lang: Lang): Facts {
  const t = winterCopy(lang);
  const showShelters = intent !== "cold";
  return {
    place: placeName(near, lang),
    district: t.districtName(a.district),
    tonight: a.text.level[lang],
    tonight_low: celsius(a.cold?.minTonightC),
    feels_like_now: celsius(a.cold?.feelsLikeC),
    layers: a.text.layers?.[lang] ?? null,
    ...(showShelters
      ? {
          shelters: a.shelters.slice(0, ASK_SHELTERS_IN_REPLY).map((s) => ({
            name: s.name,
            km: s.distanceKm,
            for: t.audience[s.for],
            beds_last_night: s.lastNightText[lang],
          })),
          shelter_report_hours_old: round(a.sheltersAgeHours),
          before_going: a.text.callFirst[lang],
          helpline: "14461",
        }
      : {}),
    ...(intent === "help" ? { help_steps: [t.help.intro, t.help.say, t.help.stay], emergency_number: "112" } : {}),
    ...(a.test ? { test_data: a.test.label } : {}),
  };
}

export function winterReply(a: WinterAnswer, intent: AskIntentKind, near: AskPlace, lang: Lang): string {
  const t = winterCopy(lang);
  const level = a.text.level[lang];
  const low = a.cold?.minTonightC;
  const first = a.shelters[0];
  const nearest = first
    ? lang === "hi"
      ? `${placeName(near, lang)} से सबसे पास रैन बसेरा: ${first.name}, ${first.distanceKm} किमी`
      : `Nearest night shelter to ${placeName(near, lang)}: ${first.name}, ${first.distanceKm} km`
    : t.noShelters;
  if (intent === "cold") return join([level, low != null ? t.tonight(low) : "", a.text.layers?.[lang] ?? ""], lang);
  if (intent === "help") {
    const call = lang === "hi" ? "14461 पर कॉल करें, DUSIB की रैन बसेरा हेल्पलाइन (24×7, मुफ़्त)" : "Call 14461, the DUSIB shelter helpline (24×7, free)";
    return join([call, t.help.say, first ? nearest : ""], lang);
  }
  return join([level, nearest, first ? a.text.callFirst[lang] : ""], lang);
}

// ------------------------------------------------------------------ Fixed sentences

export const ASK_TEXT = {
  other: (reason: AskReason, lang: AskLang) => {
    const hi = lang === "hi";
    switch (reason) {
      case "medical":
        return hi
          ? "मैं चिकित्सा सलाह नहीं दे सकता। किसी की तबीयत खराब हो तो 112 पर कॉल करें।"
          : "I can't give medical advice. If someone is unwell, call 112.";
      case "emergency":
        return hi
          ? "किसी की जान खतरे में हो तो अभी 112 पर कॉल करें। रैन बसेरे की बचाव टीम के लिए 14461 पर कॉल करें।"
          : "If someone is in danger, call 112 now. For a shelter rescue team, call 14461.";
      default:
        return hi
          ? "मैं दिल्ली में यात्रा की योजना, रैन बसेरा या आज रात की ठंड बता सकता हूँ। जैसे पूछें: 'कश्मीरी गेट के पास रैन बसेरा'।"
          : "I can plan a trip, find a night shelter or tell you tonight's cold in Delhi. Try: 'Shelter near Kashmere Gate'.";
    }
  },
  missingTo: (lang: AskLang) =>
    lang === "hi" ? "आप कहाँ जाना चाहते हैं? दिल्ली का कोई मेट्रो स्टेशन या जगह बताएँ।" : "Where do you want to go? Say a metro station or landmark in Delhi.",
  missingFrom: (lang: AskLang) =>
    lang === "hi"
      ? "आप कहाँ से निकल रहे हैं? कोई मेट्रो स्टेशन या जगह बताएँ, जैसे 'राजीव चौक से'।"
      : "Where are you starting from? Say a metro station or landmark, like 'from Rajiv Chowk'.",
  missingNear: (lang: AskLang) =>
    lang === "hi" ? "कौन सा इलाका? कोई मेट्रो स्टेशन, जगह या ज़िला बताएँ।" : "Which area? Say a metro station, landmark or district.",
  unknownPlace: (name: string, lang: AskLang) =>
    lang === "hi"
      ? `ClearAir की दिल्ली की जगहों में "${name}" नहीं मिला। पास का कोई मेट्रो स्टेशन या जगह बताएँ।`
      : `I couldn't find "${name}" among ClearAir's Delhi places. Try a nearby metro station or landmark.`,
  outside: (lang: AskLang) => (lang === "hi" ? "यह यात्रा ClearAir के दिल्ली क्षेत्र से बाहर है।" : "That trip is outside ClearAir's Delhi coverage."),
  unavailable: (winter: boolean, lang: AskLang) =>
    lang === "hi"
      ? `ClearAir का डेटा अभी उपलब्ध नहीं है। थोड़ी देर में फिर कोशिश करें।${winter ? " रैन बसेरे के लिए 14461 पर कॉल करें।" : ""}`
      : `ClearAir's data isn't available right now. Try again in a minute.${winter ? " For a shelter, call 14461." : ""}`,
  notHeard: (lang: AskLang) => (lang === "hi" ? "मैं सुन नहीं पाया। फिर से बोलें या लिखकर पूछें।" : "I didn't catch that. Please try again, or type your question."),
  callFirst: (lang: AskLang) => (lang === "hi" ? "जाने से पहले 14461 पर फ़ोन करें।" : "Call 14461 before going."),
};
