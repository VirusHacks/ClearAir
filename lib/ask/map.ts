/**
 * Ask ClearAir on the Map tab. The screen sends what it already shows — the
 * district, the place in view and the nearby places with their distance,
 * direction, AQI and temperature — and every map answer is assembled here from
 * those values, so it always matches the cards beside it. AI only chooses the
 * request (lib/ask/intent.ts); it never words a map answer or makes a number.
 */
import { getAqiCategory } from "../aqi";
import { layersAdvice } from "../cold/level";
import { distanceLabel, relativeDirection, type ExploreFilter } from "../cold/directions";
import { districtAt } from "../cold/districts";
import { DELHI, inBox } from "../live-data/city";
import { MASK_MIN_AQI } from "../plan/config";
import { normalizePlace, placeScore, resolvePlace } from "./places";
import type { AskLang } from "./types";

export const MAP_KINDS = ["park", "sight", "transit", "shelter", "hospital", "other"] as const;
export type MapKind = (typeof MAP_KINDS)[number];
export type MapCamera = "aerial" | "street" | "zoom_in" | "zoom_out";

export interface MapPlace {
  id: string;
  name: string;
  kind: MapKind;
  metres: number;
  /** Degrees from the camera's heading: 0 ahead, 90 right, -90 left. */
  turn: number;
  aqi: number | null;
  tempC: number | null;
}

export interface MapView {
  district: { id: string; name: string };
  point: { lat: number; lon: number };
  here: { name: string | null; aqi: number | null; tempC: number | null; feelsLikeC: number | null; lowTonightC: number | null };
  places: MapPlace[];
  filter: ExploreFilter;
  camera: "aerial" | "street";
}

export type MapAction =
  | { type: "visit"; id: string; name: string }
  | { type: "goto"; name: string; point: { lat: number; lon: number }; district: string }
  | { type: "filter"; filter: ExploreFilter }
  | { type: "camera"; mode: MapCamera };

export const MAX_MAP_PLACES = 20;
const FILTERS: readonly ExploreFilter[] = ["explore", "parks", "sights", "transit", "shelters"];
/** Station-based AQI at nearby points: smaller differences than this aren't meaningful. */
export const SAME_AIR_AQI = 20;
/** "Nearby" for ranking air: about a 20-minute walk. */
const CLEANEST_WITHIN_M = 1500;

// ------------------------------------------------------------------ Validation

const ID = /^[\w:.-]{1,80}$/;
/** One line of plain text: line breaks and runs of spaces collapse, so a name can't add lines to the model's instructions. */
const text = (v: unknown, max = 100) => {
  if (typeof v !== "string" || v.length > max) return null;
  const t = v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  return t || null;
};
const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const optNum = (v: unknown, lo: number, hi: number): number | null | undefined => (v === null ? null : (num(v, lo, hi) ?? undefined));

/** The screen's map context, checked field by field. Coordinates must already be rounded to about 100 m. */
export function parseMapView(raw: unknown): MapView | string {
  if (!raw || typeof raw !== "object") return "view must be an object";
  const v = raw as Record<string, unknown>;
  const d = v.district as Record<string, unknown> | undefined;
  const district = d && text(d.id, 40) && text(d.name, 60) ? { id: text(d.id, 40)!, name: text(d.name, 60)! } : null;
  if (!district) return "view.district needs id and name";
  const p = v.point as Record<string, unknown> | undefined;
  const lat = num(p?.lat, -90, 90), lon = num(p?.lon, -180, 180);
  if (lat === null || lon === null) return "view.point needs lat and lon";
  if (Math.round(lat * 1000) !== lat * 1000 || Math.round(lon * 1000) !== lon * 1000) return "view.point must be rounded to 3 decimal places";
  if (!inBox(DELHI.bbox, lat, lon)) return "view.point is outside Delhi";
  const h = (v.here ?? {}) as Record<string, unknown>;
  const here = {
    name: h.name == null ? null : text(h.name),
    aqi: optNum(h.aqi, 0, 999), tempC: optNum(h.tempC, -20, 55), feelsLikeC: optNum(h.feelsLikeC, -30, 60), lowTonightC: optNum(h.lowTonightC, -20, 50),
  };
  if (Object.values(here).some((x) => x === undefined)) return "view.here has an invalid value";
  if (!Array.isArray(v.places) || v.places.length > MAX_MAP_PLACES) return `view.places must be a list of at most ${MAX_MAP_PLACES}`;
  const places: MapPlace[] = [];
  for (const raw of v.places as unknown[]) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const id = typeof r.id === "string" && ID.test(r.id) ? r.id : null;
    const name = text(r.name);
    const kind = (MAP_KINDS as readonly string[]).includes(r.kind as string) ? (r.kind as MapKind) : null;
    const metres = num(r.metres, 0, 30000), turn = num(r.turn, -360, 360);
    const aqi = optNum(r.aqi, 0, 999), tempC = optNum(r.tempC, -20, 55);
    if (!id || !name || !kind || metres === null || turn === null || aqi === undefined || tempC === undefined) return "view.places has an invalid place";
    places.push({ id, name, kind, metres: Math.round(metres), turn, aqi: aqi === null ? null : Math.round(aqi), tempC });
  }
  places.sort((a, b) => a.metres - b.metres);
  const filter = (FILTERS as readonly string[]).includes(v.filter as string) ? (v.filter as ExploreFilter) : "explore";
  const camera = v.camera === "street" ? "street" : "aerial";
  return { district, point: { lat, lon }, here: { ...here } as MapView["here"], places, filter, camera };
}

// ------------------------------------------------------------------ Matching

export const KIND_FILTER: Record<MapKind | "any", ExploreFilter> = {
  any: "explore", park: "parks", sight: "sights", transit: "transit", shelter: "shelters", hospital: "explore", other: "explore",
};

/** A place on screen by name (forgiving spelling), or the nearest of a kind. */
export function findOnMap(view: MapView, target: string, kind: MapKind | "any"): MapPlace | null {
  if (target) {
    const q = normalizePlace(target);
    let best: { p: MapPlace; s: number } | null = null;
    for (const p of view.places) {
      const s = placeScore(q, normalizePlace(p.name));
      if (s <= 3 && (!best || s < best.s || (s === best.s && p.metres < best.p.metres))) best = { p, s };
    }
    if (best) return best.p;
    return null;
  }
  if (kind === "any") return null;
  return view.places.find((p) => p.kind === kind && p.metres > 35) ?? null;
}

// ------------------------------------------------------------------ Wording

const CATEGORY_HI: Record<string, string> = { Good: "अच्छी", Satisfactory: "संतोषजनक", Moderate: "मध्यम", Poor: "ख़राब", "Very Poor": "बहुत ख़राब", Severe: "गंभीर" };
const KIND_WORD: Record<MapKind, Record<AskLang, [string, string]>> = {
  park: { en: ["park", "parks"], hi: ["पार्क", "पार्क"] },
  sight: { en: ["place to see", "places to see"], hi: ["देखने की जगह", "देखने की जगहें"] },
  transit: { en: ["metro or railway station", "stations"], hi: ["मेट्रो या रेलवे स्टेशन", "स्टेशन"] },
  shelter: { en: ["night shelter", "night shelters"], hi: ["रैन बसेरा", "रैन बसेरे"] },
  hospital: { en: ["hospital", "hospitals"], hi: ["अस्पताल", "अस्पताल"] },
  other: { en: ["place", "places"], hi: ["जगह", "जगहें"] },
};
const category = (aqi: number, lang: AskLang) => (lang === "hi" ? CATEGORY_HI[getAqiCategory(aqi)] ?? getAqiCategory(aqi) : getAqiCategory(aqi));
const where = (p: MapPlace, lang: AskLang) =>
  p.metres <= 35 ? (lang === "hi" ? "यहीं" : "right here") : `${distanceLabel(p.metres)} ${relativeDirection(p.turn, 0, lang)}`;
const end = (s: string, lang: AskLang) => (/[.!?।]$/.test(s) ? s : s + (lang === "hi" ? "।" : "."));
const join = (parts: (string | false | null | undefined)[], lang: AskLang) => parts.filter((p): p is string => !!p).map((p) => end(p, lang)).join(" ");

export interface MapAnswer {
  reply: string;
  action: MapAction | null;
  /** Places the answer names, offered as buttons. */
  places: { id: string; name: string }[];
}

const asChip = (p: MapPlace) => ({ id: p.id, name: p.name });

export function mapGo(view: MapView, target: string, kind: MapKind | "any", lang: AskLang): MapAnswer {
  const hi = lang === "hi";
  let onMap = findOnMap(view, target, kind);
  // Already there ("the nearest park" read as the park in view): go to the nearest other one of its kind.
  if (onMap && onMap.metres <= 35) onMap = findOnMap(view, "", onMap.kind) ?? onMap;
  if (onMap) {
    return {
      reply: hi ? `${onMap.name} चल रहे हैं, ${where(onMap, lang)}।` : `Going to ${onMap.name}, ${where(onMap, lang)}.`,
      action: { type: "visit", id: onMap.id, name: onMap.name },
      places: [],
    };
  }
  if (target) {
    // Elsewhere in Delhi: open that place's district at the place.
    const place = resolvePlace(target);
    if (place) {
      const district = districtAt(place.point).id;
      return {
        reply: hi ? `नक्शे पर ${place.name} खोल रहे हैं।` : `Opening ${place.name} on the map.`,
        action: { type: "goto", name: place.name, point: place.point, district },
        places: [],
      };
    }
    return {
      reply: hi ? `नक्शे पर "${target}" नहीं मिला। कोई पास की जगह या मेट्रो स्टेशन बताएँ।` : `I couldn't find "${target}" on the map. Try a nearby place or metro station.`,
      action: null, places: [],
    };
  }
  const word = KIND_WORD[kind === "any" ? "other" : kind][lang];
  return {
    reply: hi ? `नक्शे के इस हिस्से में कोई ${word[0]} नहीं है।` : `There's no ${word[0]} on this part of the map.`,
    action: kind === "any" ? null : { type: "filter", filter: KIND_FILTER[kind] },
    places: [],
  };
}

export function mapShow(view: MapView, kind: MapKind | "any", lang: AskLang): MapAnswer {
  const hi = lang === "hi";
  const filter = KIND_FILTER[kind];
  const list = (kind === "any" ? view.places : view.places.filter((p) => p.kind === kind)).filter((p) => p.metres > 35).slice(0, 3);
  const word = KIND_WORD[kind === "any" ? "other" : kind][lang][1];
  const first = list[0];
  const lead = kind === "any" ? (hi ? "आसपास की सभी जगहें दिखा रहे हैं" : "Showing all nearby places") : hi ? `${word} दिखा रहे हैं` : `Showing ${word}`;
  return {
    reply: first ? join([lead, hi ? `सबसे पास: ${first.name}, ${where(first, lang)}` : `Nearest: ${first.name}, ${where(first, lang)}`], lang) : join([lead, hi ? "पास में कोई नहीं मिला" : "None mapped near here"], lang),
    action: { type: "filter", filter },
    places: list.map(asChip),
  };
}

export function mapCamera(mode: MapCamera, lang: AskLang): MapAnswer {
  const words: Record<MapCamera, [string, string]> = {
    aerial: ["Aerial view", "ऊपर से दृश्य"], street: ["Street view", "सड़क से दृश्य"], zoom_in: ["Zooming in", "पास से दिखा रहे हैं"], zoom_out: ["Zooming out", "दूर से दिखा रहे हैं"],
  };
  return { reply: end(words[mode][lang === "hi" ? 1 : 0], lang), action: { type: "camera", mode }, places: [] };
}

export function mapAround(view: MapView, lang: AskLang): MapAnswer {
  const hi = lang === "hi";
  const seen = new Set<string>();
  const list = view.places.filter((p) => p.kind !== "hospital" && !seen.has(p.name) && seen.add(p.name)).slice(0, 4);
  if (!list.length) return { reply: hi ? "नक्शे के इस हिस्से में कोई जगह दर्ज नहीं है।" : "No mapped places on this part of the map.", action: null, places: [] };
  const items = list.map((p) => `${p.name}, ${where(p, lang)}`);
  return { reply: end((hi ? "आसपास: " : "Around you: ") + items.join("; "), lang), action: null, places: list.map(asChip) };
}

export function mapCleanest(view: MapView, kind: MapKind | "any", lang: AskLang): MapAnswer {
  const hi = lang === "hi";
  const read = view.places.filter((p) => p.aqi !== null && p.metres <= CLEANEST_WITHIN_M && (kind === "any" ? p.kind !== "hospital" : p.kind === kind));
  if (!read.length) {
    return { reply: hi ? "पास की जगहों के लिए हाल की हवा की रीडिंग नहीं है।" : "There are no recent air readings for places near here.", action: null, places: [] };
  }
  const sorted = [...read].sort((a, b) => a.aqi! - b.aqi! || a.metres - b.metres);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const here = view.here.aqi;
  // Cleaner only if clearly better than where the person is (when known) and than the rest.
  const gain = here !== null ? here - best.aqi! : worst.aqi! - best.aqi!;
  if (gain < SAME_AIR_AQI) {
    // Readings this close come from the same few stations: no place is really cleaner.
    const nearest = [...read].sort((a, b) => a.metres - b.metres)[0];
    const lo = Math.min(best.aqi!, here ?? best.aqi!), hi_ = Math.max(worst.aqi!, here ?? worst.aqi!);
    const range = lo === hi_ ? `AQI ${lo}` : `AQI ${lo}–${hi_}`;
    return {
      reply: hi
        ? join([`आसपास हवा लगभग एक जैसी है (${range}, ${category(best.aqi!, lang)})`, `सबसे पास: ${nearest.name}, ${where(nearest, lang)}`], lang)
        : join([`The air is about the same nearby (${range}, ${category(best.aqi!, lang)})`, `Nearest: ${nearest.name}, ${where(nearest, lang)}`], lang),
      action: null,
      places: [asChip(nearest)],
    };
  }
  return {
    reply: hi
      ? join([`सबसे साफ़ हवा: ${best.name}, ${where(best, lang)}, AQI ${best.aqi} (${category(best.aqi!, lang)})`, here !== null && `यहाँ AQI ${here} है`], lang)
      : join([`Cleanest air nearby: ${best.name}, ${where(best, lang)}, AQI ${best.aqi} (${category(best.aqi!, lang)})`, here !== null && `Here it's AQI ${here}`], lang),
    action: null,
    places: sorted.slice(0, 3).map(asChip),
  };
}

/** "Is it okay to stay here?": the spot's air and cold with ClearAir's own mask and layers rules. Never "safe". */
export function mapStay(view: MapView, lang: AskLang): MapAnswer {
  const hi = lang === "hi";
  const { aqi, feelsLikeC, lowTonightC } = view.here;
  const name = view.here.name ?? view.district.name;
  const air = aqi === null
    ? (hi ? `${name} में अभी हवा की हाल की रीडिंग नहीं है` : `There's no recent air reading at ${name}`)
    : hi ? `${name} में हवा ${category(aqi, lang)} है (AQI ${aqi})` : `Air at ${name}: ${category(aqi, lang)} (AQI ${aqi})`;
  const mask = aqi !== null && aqi >= MASK_MIN_AQI && (hi ? "बाहर रुकें तो N95 मास्क पहनें" : "Wear an N95 mask if you stay outside");
  const cold = [
    feelsLikeC !== null && (hi ? `महसूस ${Math.round(feelsLikeC)}°C` : `Feels like ${Math.round(feelsLikeC)}°C`),
    lowTonightC !== null && (hi ? `आज रात न्यूनतम ${Math.round(lowTonightC)}°C` : `tonight's low ${Math.round(lowTonightC)}°C`),
  ].filter(Boolean).join(hi ? ", " : "; ");
  const layers = layersAdvice(feelsLikeC) && (hi ? "गर्म कपड़ों की परतें पहनें; सिर और हाथ ढकें" : "Wear layers; cover your head and hands");
  return { reply: join([air, mask, cold, layers], lang), action: null, places: [] };
}
