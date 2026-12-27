/**
 * The Map tab's context for a question: what the screen already shows, in the
 * shape the server checks (lib/ask/map.ts, parseMapView). Pure, so it is tested
 * against that check (map-context.test.ts).
 */
import type { CityPin } from "../cold/city-places";
import { nearby, type ExploreFilter } from "../cold/journey";
import { districtWeather } from "../cold/place-weather";
import { pointAir } from "../plan/point";
import { roundPoint } from "../plan/places";
import type { GeoPoint } from "../../types/api";
import type { LiveSnapshot } from "../../types/live";
import type { MapKind, MapView } from "./map";

/** Mirrors the server's check (lib/ask/map.ts); a place it would refuse is left out. */
const PLACE_ID = /^[\w:.-]{1,80}$/;
const MAX_PLACES = 20;
/** About 40 minutes' walk: farther places aren't "nearby" on this map. */
const MAX_METRES = 3000;

const kindOf = (spot: CityPin): MapKind =>
  spot.shelter ? "shelter"
  : spot.kind === "park" ? "park"
  : spot.kind === "metro" || spot.kind === "railway" ? "transit"
  : spot.kind === "hospital" ? "hospital"
  : spot.kind === "landmark" || spot.kind === "culture" || spot.kind === "gurdwara" ? "sight"
  : "other";
const signed = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const round = (n: number | null) => (n === null ? null : Math.round(n));

/** What the screen shows, as the map context for a question. */
export function mapContext(args: {
  view: { point: GeoPoint; heading: number }; pins: readonly CityPin[]; snapshot: LiveSnapshot | null; now: Date;
  district: { id: string; name: string }; filter: ExploreFilter; camera: "aerial" | "street";
  /** What the scene's heading calls this spot (a street, a place), used when no place is in view. */
  spotName?: string | null;
}): MapView {
  const { view, pins, snapshot, now, district } = args;
  const rows = nearby(view.point, pins);
  const seen = new Set<string>();
  const places: MapView["places"] = [];
  for (const r of rows) {
    if (places.length >= MAX_PLACES || r.metres > MAX_METRES) break;
    const key = r.spot.name.trim().toLowerCase();
    if (seen.has(key) || !PLACE_ID.test(r.spot.id) || r.spot.name.length > 100) continue;
    seen.add(key);
    const aqi = pointAir(r.spot.location, snapshot, now).aqi;
    const temp = districtWeather(r.spot.district, snapshot, now).temp;
    places.push({ id: r.spot.id, name: r.spot.name.trim(), kind: kindOf(r.spot), metres: Math.round(r.metres), turn: Math.round(signed(r.bearing - view.heading)), aqi: round(aqi), tempC: round(temp) });
  }
  const weather = districtWeather(district.id, snapshot, now);
  return {
    district,
    point: roundPoint(view.point),
    here: {
      name: places[0] && places[0].metres <= 35 ? places[0].name : args.spotName?.trim().slice(0, 100) || null,
      aqi: round(pointAir(view.point, snapshot, now).aqi),
      tempC: round(weather.temp), feelsLikeC: round(weather.feels), lowTonightC: round(weather.low),
    },
    places,
    filter: args.filter,
    camera: args.camera,
  };
}
