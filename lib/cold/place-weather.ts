import type { LiveSnapshot } from "../../types/live";
import type { CityPin } from "./city-places";
import { pointAir } from "../plan/point";
import { fogOnTrip } from "../plan/fog";
import { forecastAge } from "./winter-ui";

export function placeWeather(spot: CityPin, snapshot: LiveSnapshot | null, now: Date) {
  const air = pointAir(spot.location, snapshot, now);
  return {air, ...districtWeather(spot.district, snapshot, now)};
}

export function districtWeather(id: string, snapshot: LiveSnapshot | null, now: Date) {
  const cold = snapshot?.cold;
  const district = forecastAge(cold?.issuedAt,now.toISOString()) === null ? null : cold?.points.find(p => p.id === id);
  const hour = district?.hourly.find(h => {
    const elapsed = now.getTime() - Date.parse(h.time);
    return elapsed >= 0 && elapsed < 3600000;
  });
  return {temp: hour?.tempC ?? null, feels: hour?.feelsLikeC ?? null, low: district?.minTonightC ?? null};
}

export function cityVisibility(snapshot: LiveSnapshot | null, now: Date) {
  const fog = snapshot?.fog;
  if (!fog || forecastAge(fog.issuedAt,now.toISOString()) === null) return null;
  return fogOnTrip(fog,now,now,now).minVisibilityM;
}
