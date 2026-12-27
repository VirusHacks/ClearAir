/**
 * Place names from a question → a point ClearAir already knows: the pilot
 * landmarks (with their aliases), every Delhi metro station,
 * and Delhi's districts in English and Hindi. Nothing is geocoded by a third
 * party, so a name the catalogue doesn't hold is reported, never guessed.
 */
import { DELHI, inBox } from "../live-data/city";
import { DISTRICTS } from "../cold/districts";
import { DISTRICT_HI } from "../cold/copy";
import { LANDMARKS, PLACE_ALIASES } from "../plan/catalogue";
import { DELHI_METRO } from "../plan/metro";
import { placeNameHi } from "../plan/place-names";
import type { AskPlace, PlaceKind } from "./types";

interface Entry {
  name: string;
  kind: Exclude<PlaceKind, "you" | "view">;
  point: AskPlace["point"];
  keys: string[];
}

/** Lowercase letters and digits in any script, so Devanagari names match too. */
export const normalizePlace = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/\b(metro station|metro|station|railway station|district|area|ilaka|ke paas|ke pass|near)\b/g, " ")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Common spoken names for places in the catalogue. */
const EXTRA: Record<string, string[]> = {
  "Kashmere Gate": ["Kashmiri Gate", "ISBT Kashmere Gate", "ISBT"],
  AIIMS: ["Aiims hospital", "All India Institute"],
  "Chandni Chowk": ["Old Delhi"],
  "New Delhi": ["New Delhi railway station"],
  "Hauz Khas": ["Haus Khas", "Hauz khaas"],
};

/** About 100 m, as the trip and winter endpoints require. */
const roundPoint = ({ lat, lon }: AskPlace["point"]) => ({ lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 });

const KIND_RANK: Record<Entry["kind"], number> = { landmark: 0, metro: 1, district: 2 };

function build(): Entry[] {
  const out: Entry[] = [];
  const seen = new Set<string>();
  const add = (name: string, kind: Entry["kind"], point: AskPlace["point"], keys: string[]) => {
    const id = `${kind}:${normalizePlace(name)}`;
    if (seen.has(id)) return;
    seen.add(id);
    const all = [name, ...(kind === "district" ? [] : [placeNameHi(name) ?? ""]), ...keys, ...(EXTRA[name] ?? [])].map(normalizePlace).filter(Boolean);
    out.push({ name, kind, point: roundPoint(point), keys: [...new Set(all)] });
  };
  for (const l of LANDMARKS) add(l.name, "landmark", l.point, PLACE_ALIASES[l.name] ?? []);
  for (const st of DELHI_METRO) if (inBox(DELHI.bbox, st.lat, st.lon)) add(st.name, "metro", { lat: st.lat, lon: st.lon }, PLACE_ALIASES[st.name] ?? []);
  for (const d of DISTRICTS) add(d.name, "district", d.centroid, [DISTRICT_HI[d.id] ?? ""]);
  return out;
}

let entries: Entry[] | null = null;
const all = () => (entries ??= build());

/** Edit distance, capped: enough to forgive "Conaught Place" or "Kashmiri Gate". */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** How well a normalised query matches a normalised name: 0 exact … 3 loose, 9 no match. */
export function placeScore(q: string, key: string): number {
  if (key === q) return 0;
  // "Sarai Kale Khan" is the start of "Sarai Kale Khan - Nizamuddin" (strong), and merely starts with "Sarai" (weak).
  if (q.length >= 4 && key.startsWith(q)) return 1;
  if (q.length >= 5 && key.includes(q)) return 2;
  const max = q.length >= 9 ? 2 : q.length >= 5 ? 1 : 0;
  if (max && distance(q, key, max) <= max) return 2;
  return key.length >= 5 && q.startsWith(key) ? 3 : 9;
}

/** Too broad to be a place: the whole city. */
const NOT_A_PLACE = new Set(["delhi", "dilli", "दिल्ली", "ncr"]);

/** The best match for a spoken or typed place name, or null when ClearAir doesn't know it. */
export function resolvePlace(name: string): AskPlace | null {
  const q = normalizePlace(name);
  if (q.length < 2 || NOT_A_PLACE.has(q)) return null;
  let best: { e: Entry; s: number } | null = null;
  for (const e of all()) {
    const s = Math.min(...e.keys.map((k) => placeScore(q, k)));
    if (s > 3) continue;
    if (
      !best ||
      s < best.s ||
      (s === best.s && (KIND_RANK[e.kind] < KIND_RANK[best.e.kind] || (KIND_RANK[e.kind] === KIND_RANK[best.e.kind] && e.name.length < best.e.name.length)))
    ) {
      best = { e, s };
    }
  }
  return best ? { name: best.e.name, point: best.e.point, kind: best.e.kind } : null;
}
