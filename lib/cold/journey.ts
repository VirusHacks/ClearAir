import type { GeoPoint } from "../../types/api";
import type { CityPin } from "./city-places";
import { distanceKm } from "../geo";

export function nearby(at: GeoPoint, pins: readonly CityPin[]) {
  return pins.map(spot => ({
    spot, metres: distanceKm(at, spot.location) * 1000,
    bearing: Math.atan2((spot.location.lon - at.lon) * Math.cos(at.lat * Math.PI / 180), spot.location.lat - at.lat) * 180 / Math.PI,
  })).sort((a,b) => a.metres - b.metres);
}

export function distanceLabel(m: number) {
  return m < 25 ? "<25 m" : m < 995 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toFixed(1) + " km";
}

export function departure(leaveAt: string | null, now: number) {
  if (!leaveAt) return null;
  const delta = Date.parse(leaveAt) - now;
  return delta > -60000 && delta <= 600000 ? Math.max(0, Math.ceil(delta / 60000)) : null;
}

export function relativeDirection(bearing: number, heading: number, lang: "en" | "hi") {
  const sector = Math.round(((bearing - heading + 720) % 360) / 45) % 8;
  return (lang === "hi"
    ? ["आगे", "आगे दाएँ", "दाएँ", "पीछे दाएँ", "पीछे", "पीछे बाएँ", "बाएँ", "आगे बाएँ"]
    : ["ahead", "ahead right", "right", "behind right", "behind", "behind left", "left", "ahead left"])[sector];
}

export function placeLabel(spot: CityPin, lang: "en" | "hi") {
  const names = {
    park: ["Park", "पार्क"], landmark: ["Landmark", "प्रमुख स्थल"], culture: ["Arts & sport", "कला व खेल"],
    metro: ["Metro", "मेट्रो"], railway: ["Railway", "रेलवे"], hospital: ["Hospital", "अस्पताल"],
    gurdwara: ["Gurdwara", "गुरुद्वारा"], shelter: ["Shelter", "आश्रय"],
  };
  return names[spot.kind ?? "shelter"][lang === "hi" ? 1 : 0];
}

export type NearbyRow = ReturnType<typeof nearby>[number];
export type ExploreFilter = "explore" | "parks" | "sights" | "transit" | "shelters";
export function discoveryRows(rows: NearbyRow[], filter: ExploreFilter) {
  const seen = new Set<string>();
  const unique = rows.filter(({spot}) => {
    const key = spot.name.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (filter !== "explore") return unique.filter(({spot}) => {
    if (filter === "parks") return spot.kind === "park";
    if (filter === "transit") return spot.kind === "metro" || spot.kind === "railway";
    if (filter === "shelters") return !!spot.shelter;
    return spot.kind === "culture" || spot.kind === "landmark" || spot.kind === "gurdwara";
  });
  const local = unique.filter(r => !r.spot.shelter && r.spot.kind !== "hospital");
  const kinds = new Set<string>();
  const mixed = local.filter(({spot}) => {
    const kind = spot.kind ?? "";
    if (kinds.has(kind)) return false;
    kinds.add(kind);
    return true;
  });
  const highlights = mixed.filter(r => r.metres <= 1500);
  const park = highlights.find(r => r.spot.kind === "park");
  const top = highlights.slice(0,3);
  if (park && !top.includes(park)) top[2] = park;
  return [...top, ...local.filter(r => !top.includes(r))];
}
