"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { DELHI_GEO_BOUNDS as bounds, delhiToGeo } from "@/lib/cities/delhi-bounds";
import { HOME, LANDMARK_NAMES, PHONE, nextDeparture } from "@/lib/plan/copy";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { roundPoint, tripFromParams, usePlanStore, type Place, type TripInput } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";

export const landmarks = [
  [28.632, 77.219],
  [28.613, 77.229],
  [28.629, 77.241],
  [28.625, 77.234],
  [28.6, 77.227],
  [28.593, 77.219],
  [28.645, 77.189],
  [28.656, 77.23],
].map(([lat, lon], i) => ({ point: { lat, lon }, name: LANDMARK_NAMES[i] }));

const inside = ({ lat, lon }: GeoPoint) =>
  lat >= bounds.minLat && lat <= bounds.maxLat && lon >= bounds.minLon && lon <= bounds.maxLon;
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
  const { trip, places, answer, status, savePlace, load, clearPlan, fixture } = usePlanStore();
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState("");
  const locationRequest = useRef(0);
  const invalidateLocation = useEffectEvent(() => {
    locationRequest.current++;
  });
  const [now, setNow] = useState("");

  function cancelLocation() {
    locationRequest.current++;
    setLocating(false);
    setNotice("");
  }

  function locate(done: () => void) {
    const id = ++locationRequest.current;
    setLocating(true);
    setNotice("");
    const failed = (message: string) => {
      if (id !== locationRequest.current) return;
      setLocating(false);
      setNotice(message);
    };
    if (!navigator.geolocation) return failed(PHONE.locationDenied);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== locationRequest.current) return;
        const from = roundPoint({ lat: coords.latitude, lon: coords.longitude });
        if (!inside(from)) return failed(HOME.outside);
        setLocating(false);
        updateTrip({ from, gps: true });
        done();
      },
      (e) => failed(e.code === 3 ? HOME.timeout : PHONE.locationDenied),
      { timeout: 8000, maximumAge: 60000 },
    );
  }

  useEffect(() => {
    const tick = () => setNow(new Date().toISOString());
    const clock = window.setInterval(tick, 30000);
    const timer = window.setTimeout(() => {
      tick();
      const s = usePlanStore.getState();
      const page = new URL(window.location.href);
      const params = page.searchParams;
      const link = tripFromParams(params);
      s.setFixture(process.env.NODE_ENV === "development" ? params.get("fixture") : null);
      if (link) {
        s.setTrip({ mode: "metro", leaveAt: null, ...link.trip });
        // Import once. Reloading after an edit or removal must not replay old pins.
        for (const key of ["from", "to", "leave", "mode", "purpose"]) params.delete(key);
        window.history.replaceState(window.history.state, "", page);
      }
      const { leaveAt } = usePlanStore.getState().trip;
      if (leaveAt && Date.parse(leaveAt) < Date.now()) {
        const ist = new Date(Date.parse(leaveAt) + 19800000).toISOString().slice(11, 16);
        s.setTrip({ leaveAt: nextDeparture(ist, new Date()) });
      }
      void s.load();
    }, 0);
    const offline = () => usePlanStore.getState().disconnect();
    window.addEventListener("offline", offline);
    return () => {
      invalidateLocation();
      window.clearTimeout(timer);
      window.clearInterval(clock);
      window.removeEventListener("offline", offline);
    };
  }, []);

  function choose(end: End, point: GeoPoint, place?: Place, saveAs?: Place) {
    cancelLocation();
    if (end === "from") updateTrip({ from: point });
    else {
      const school = place ? place === "school" : same(roundPoint(point), places.school);
      const state = usePlanStore.getState();
      state.setTrip({ to: point, purpose: school ? "school" : undefined });
      if (saveAs) state.savePlace(saveAs);
      void state.load();
    }
  }

  function save(place: Place) {
    savePlace(place);
    void load();
  }

  function remove() {
    cancelLocation();
    clearPlan();
    usePlanStore.persist?.clearStorage();
  }

  const from = trip.gps && trip.from ? PHONE.gps : trip.from ? pinName(trip.from) : PHONE.from;
  const to =
    trip.purpose === "school"
      ? PHONE.school
      : same(places.office, trip.to)
        ? PHONE.office
        : trip.to
          ? pinName(trip.to)
          : PHONE.to;
  return {
    trip,
    places,
    answer,
    status,
    load,
    save,
    choose,
    locate,
    cancelLocation,
    locating,
    notice,
    now,
    remove,
    from,
    to,
    fixture,
  };
}

export type PlannerState = ReturnType<typeof usePlanner>;

export function useMapPicker(enabled: boolean, select: (point: GeoPoint | null) => void) {
  const pick = useEffectEvent((x: number, z: number) => {
    const point = roundPoint(delhiToGeo(x, z));
    select(inside(point) ? point : null);
  });
  useEffect(() => {
    if (!enabled) return;
    useDelhiMapStore.setState({ pickGround: (x, z) => pick(x, z) });
    return () => {
      useDelhiMapStore.setState({ pickGround: undefined });
    };
  }, [enabled]);
}
