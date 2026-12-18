"use client";

import { useEffect, useState } from "react";
import { DELHI_GEO_BOUNDS as bounds, delhiToGeo } from "@/lib/cities/delhi-bounds";
import { LANDMARK_NAMES, PHONE, nextDeparture } from "@/lib/plan/copy";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { departureSlider, roundPoint, tripFromParams, usePlanStore, type Place, type TripInput } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";

export const landmarks = [
  [28.632, 77.219], [28.613, 77.229], [28.629, 77.241], [28.625, 77.234],
  [28.600, 77.227], [28.593, 77.219], [28.645, 77.189], [28.656, 77.230],
].map(([lat, lon], i) => ({ point: { lat, lon }, name: LANDMARK_NAMES[i] }));

const inside = ({ lat, lon }: GeoPoint) => lat >= bounds.minLat && lat <= bounds.maxLat && lon >= bounds.minLon && lon <= bounds.maxLon;
export const same = (a?: GeoPoint | null, b?: GeoPoint | null) => !!a && !!b && a.lat === b.lat && a.lon === b.lon;
export const pinName = (point: GeoPoint) => landmarks.find((l) => same(l.point, point))?.name ?? PHONE.pin;
export const placeKeys: Place[] = ["office", "school"];
export type End = "from" | "to";

export function updateTrip(patch: Partial<TripInput>) {
  const s = usePlanStore.getState();
  s.setTrip(patch);
  void s.load();
}

export function usePlanner() {
  const { trip, places, answer, status, savePlace, load } = usePlanStore();
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState("");
  const [picking, setPicking] = useState<End | null>(null);
  const [compare, setCompare] = useState(false);

  function locate() {
    setLocating(true);
    setNotice("");
    const failed = () => {
      setLocating(false);
      if (!usePlanStore.getState().trip.from) setNotice(PHONE.locationDenied);
    };
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocating(false);
      if (usePlanStore.getState().trip.from) return;
      const from = roundPoint({ lat: coords.latitude, lon: coords.longitude });
      if (!inside(from)) return setNotice(PHONE.outside);
      updateTrip({ from, gps: true });
    }, failed, { timeout: 8000, maximumAge: 60000 });
  }

  useEffect(() => {
    // Defer the permission request until after React's development effect replay.
    const timer = window.setTimeout(() => {
      const s = usePlanStore.getState();
      const params = new URLSearchParams(window.location.search);
      const url = tripFromParams(params);
      const fixture = process.env.NODE_ENV === "development" ? params.get("fixture") : null;
      s.setFixture(fixture);
      if (url) s.setTrip({ ...url.trip, purpose: params.get("purpose") === "school" ? "school" : undefined });
      const { from, to, leaveAt } = usePlanStore.getState().trip;
      if (leaveAt && Date.parse(leaveAt) < Date.now()) {
        const ist = new Date(Date.parse(leaveAt) + 19800000).toISOString().slice(11, 16);
        s.setTrip({ leaveAt: nextDeparture(ist, new Date()) });
      }
      if (!fixture && (!from || !to)) void fetch("/api/air-quality/live?city=delhi").catch(() => {});
      void s.load();
      if (!from) locate();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function choose(end: End, point: GeoPoint, place?: Place) {
    setPicking(null);
    setNotice("");
    if (end === "from") {
      setLocating(false);
      updateTrip({ from: point });
    } else {
      const school = place ? place === "school" : same(roundPoint(point), places.school);
      updateTrip({ to: point, purpose: school ? "school" : undefined });
    }
  }

  useEffect(() => {
    useDelhiMapStore.setState({
      pickGround(x, z) {
        if (compare) return;
        const point = roundPoint(delhiToGeo(x, z));
        if (!inside(point)) return setNotice(PHONE.outside);
        choose(picking ?? (usePlanStore.getState().trip.from ? "to" : "from"), point);
      },
    });
    return () => { useDelhiMapStore.setState({ pickGround: undefined }); };
  });

  function save(place: Place) {
    savePlace(place);
    void load();
  }

  function toggleCompare() {
    usePlanStore.getState().setSlider(compare ? departureSlider(answer) : { kind: "later", index: 0 });
    setCompare(!compare);
  }

  return { trip, places, answer, status, load, save, choose, compare, toggleCompare, locating, notice, picking, setPicking,
    useGPS() { setPicking(null); updateTrip({ from: null, gps: true }); locate(); },
  };
}
