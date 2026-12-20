import { districtAt } from "./districts";
import { inWinter, type Shelter } from "./shelters";
import discovery from "../../data/delhi-discovery.json";
import gate from "../../data/delhi-india-gate.json";
import { catalogue } from "../plan/places";
import { WARM_PLACES, type WarmKind } from "./warm";
import type { GeoPoint } from "../../types/api";

export type CityPin = { id: string; district: string; name: string; location: GeoPoint; kind?: WarmKind | "landmark" | "park" | "culture"; shelter?: Shelter };
const publicPlaces: CityPin[] = WARM_PLACES.map((p) => ({
  id: "p-" + p.id,
  kind: p.kind,
  district: districtAt(p).id,
  name: p.name,
  location: p,
}));
export const landmarks: CityPin[] = [...discovery.places as CityPin[], ...catalogue.filter(p => p.kind === "landmark").map((p): CityPin => ({
  id: p.id, district: districtAt(p.point).id, name: p.name, location: p.name === "India Gate" ? gate : p.point, kind: p.name === "Lodhi Garden" ? "park" : "landmark",
}))];
export function publicPins(shelters: Shelter[], now: Date): CityPin[] {
  const winter = inWinter(now);
  return [
    ...shelters.flatMap((s) =>
      s.location && s.district && !(winter && s.section === "summer")
        ? [{ id: "s-" + s.nsid, district: s.district, name: s.name, location: s.location, shelter: s }]
        : [],
    ),
    ...publicPlaces,
  ];
}
// Never add up reports from different nights or treat an absent report as zero.
export function districtReport(rows: Shelter[], id: string, now: Date) {
  const winter = inWinter(now);
  const current = rows.filter((s) => s.district === id && !(winter && s.section === "summer"));
  const date =
    current
      .flatMap((s) => (s.lastNight ? [s.lastNight.date] : []))
      .sort()
      .at(-1) ?? null;
  const reported = current.filter((s) => s.lastNight?.date === date);
  return {
    count: current.length,
    date,
    capacity: reported.reduce((a, s) => a + s.capacity, 0),
    used: reported.reduce((a, s) => a + s.lastNight!.used, 0),
  };
}
