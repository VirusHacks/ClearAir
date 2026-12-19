/** Warm public places (data/delhi-warm-places.json, from OpenStreetMap). Never presented as shelters. */
import file from "../../data/delhi-warm-places.json";
import type { GeoPoint } from "../../types/api";
import { distanceKm } from "./shelters";

export type WarmKind = "hospital" | "metro" | "railway" | "gurdwara";
export interface WarmPlace {
  id: string;
  kind: WarmKind;
  name: string;
  lat: number;
  lon: number;
  hours: string | null;
}

export const WARM_PLACES: readonly WarmPlace[] = file.places as WarmPlace[];
export const WARM_SOURCE = { source: file.source, attribution: file.attribution, downloadedAt: file.downloadedAt };

export function nearestWarm(p: GeoPoint, places: readonly WarmPlace[], n: number): (WarmPlace & { distanceKm: number })[] {
  return places
    .map((w) => ({ ...w, distanceKm: Math.round(distanceKm(p, w) * 10) / 10 }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, n);
}
