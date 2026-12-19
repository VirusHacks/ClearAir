/** Every winter sentence, in English and Hindi. No promises of a bed, safety or health. */
import type { ColdLevel } from "./level";

export type Lang = "en" | "hi";

const LEVEL: Record<ColdLevel, Record<Lang, string>> = {
  "severe-cold-wave": { en: "Severe cold wave tonight", hi: "आज रात भीषण शीतलहर" },
  "cold-wave": { en: "Cold wave tonight", hi: "आज रात शीतलहर" },
  cold: { en: "Cold tonight", hi: "आज रात ठंड" },
  cool: { en: "Cool tonight", hi: "आज रात हल्की ठंड" },
  unknown: { en: "No cold forecast right now", hi: "अभी ठंड का पूर्वानुमान उपलब्ध नहीं" },
};

const day = (iso: string, lang: Lang) =>
  new Date(`${iso}T12:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric", month: "short", timeZone: "Asia/Kolkata",
  });

export const COLD_TEXT = {
  level: (l: ColdLevel, lang: Lang) => LEVEL[l][lang],
  layers: (lang: Lang) => (lang === "hi" ? "गर्म कपड़ों की परतें पहनें; सिर और हाथ ढकें" : "Wear layers; cover your head and hands"),
  bedsLastNight: (used: number, capacity: number, dateIso: string, lang: Lang) =>
    lang === "hi"
      ? `${day(dateIso, lang)} की रात ${capacity} में से ${used} बिस्तर इस्तेमाल हुए (DUSIB)`
      : `${used} of ${capacity} beds used on the night of ${day(dateIso, lang)} (DUSIB)`,
  noReport: (lang: Lang) => (lang === "hi" ? "इस हफ़्ते की कोई रिपोर्ट नहीं" : "No report this week"),
  callFirst: (lang: Lang) => (lang === "hi" ? "जाने से पहले 14461 पर फ़ोन करें" : "Call 14461 before going"),
  source: (lang: Lang) => (lang === "hi" ? "पूर्वानुमान · Open-Meteo" : "Forecast · Open-Meteo"),
  publicPlace: (lang: Lang) => (lang === "hi" ? "सार्वजनिक जगह · खुलने का समय जाँचें" : "Public place · check opening hours"),
};

export const HELPLINES = [
  { id: "dusib", name: "DUSIB night shelter helpline (24×7, toll-free)", phone: "14461" },
  { id: "dusib-whatsapp", name: "DUSIB WhatsApp", whatsapp: "919871013284" },
  { id: "rain-basera", name: "Rain Basera app (DUSIB)", url: "https://play.google.com/store/search?q=rain%20basera%20dusib&c=apps" },
  { id: "emergency", name: "Emergency", phone: "112" },
] as const;
