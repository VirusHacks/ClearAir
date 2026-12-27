"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { delhiToGeo } from "@/lib/cities/delhi-bounds";
import { planCopy } from "@/lib/plan/copy";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import type { Lang } from "@/lib/cold/copy";
import { entryTab } from "@/lib/cold/entry";
import { useWinter } from "@/store/winter";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { needsRefresh, roundPoint, tripFromParams, usePlanStore, type Place, type TripInput } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";

import { inDelhi, inPilot, pinName, same } from "@/lib/plan/places";

export const placeKeys = ["office","school","home"] as const;
export function placeLabel(id:Place,labels:Partial<Record<Place,string>>,lang:Lang){
  const {PHONE,PLACES}=planCopy(lang);
  return labels[id] ?? (id==="school"?PHONE.school:id==="office"?PHONE.office:id==="home"?PLACES.home:PLACES.custom);
}
export type End = "from" | "to";

export function updateTrip(patch: Partial<TripInput>) {
  const s = usePlanStore.getState();
  s.setTrip(patch);
  void s.load();
}

export function usePlanner() {
  const { PHONE, HOME } = usePlanCopy();
  const state = usePlanStore();
  const lang = useWinter((s) => s.lang);
  const [initialTab, setInitialTab] = useState<ReturnType<typeof entryTab>>();
  const {trip,places,labels,savePlace,load,clearPlan}=state;
  const [outside,setOutside]=useState(false);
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
    setOutside(false);
  }

  function locate(done: (point:GeoPoint) => void) {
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
        if (!inDelhi(from)) return failed(HOME.outside);
        setLocating(false);
        done(from);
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
      const devStart = process.env.NODE_ENV === "development" && params.get("task") === "start";
      if (!devStart) setInitialTab(entryTab(params.get("task"), !!link));
      const hasTask = params.has("task");
      params.delete("task");
      const fixture = process.env.NODE_ENV === "development" ? params.get("fixture") : null;
      s.setFixture(fixture);
      useWinter.getState().setFixture(fixture);
      if (process.env.NODE_ENV === "development") {
        const lang = params.get("lang");
        if (lang === "en" || lang === "hi") useWinter.getState().setLang(lang);
      }
      if (link) {
        s.setTrip({ mode: "metro", leaveAt: null, ...link.trip });
        // Import once. Reloading after an edit or removal must not replay old pins.
        for (const key of ["from", "to", "leave", "mode", "purpose"]) params.delete(key);
      }
      if (link || hasTask) window.history.replaceState(window.history.state, "", page);
      // A remembered commute time keeps its habit: tomorrow's 9:00, not "now" (Stage 5).
      s.rollDeparture();
      void s.load();
    }, 0);
    const offline = () => usePlanStore.getState().disconnect();
    // Coming back online, or back to the tab, never leaves old advice on screen.
    const refresh = () => {
      const s = usePlanStore.getState();
      if (document.visibilityState === "visible" && navigator.onLine && needsRefresh(s)) {
        s.expireDeparture();
        void s.load();
      }
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    const stale = window.setInterval(refresh, 60_000);
    return () => {
      invalidateLocation();
      window.clearTimeout(timer);
      window.clearInterval(clock);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(stale);
    };
  }, []);

  useEffect(()=>{
    if(!trip.leaveAt) return;
    const timer=window.setTimeout(()=>{
      const s=usePlanStore.getState();
      s.expireDeparture();
      if(usePlanStore.getState().expiredDeparture) void s.load();
    }, Math.min(2147483647,Math.max(0,Date.parse(trip.leaveAt)-Date.now()+100)));
    return ()=>window.clearTimeout(timer);
  },[trip.leaveAt]);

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

  const savedIds=Object.keys(places) as Place[];
  function name(point:GeoPoint){
    const id=savedIds.find(id=>same(places[id],point) && id!=="school");
    return id?placeLabel(id,labels,lang):pinName(point,lang);
  }
  const from=trip.gps && trip.from? PHONE.gps : trip.from ? name(trip.from):PHONE.from;
  const to=trip.purpose==="school"?placeLabel("school",labels,lang):trip.to?name(trip.to):PHONE.to;
  return {...state, initialTab, outside,setOutside,savedIds,save,choose,locate,cancelLocation,locating,notice,now,remove,from,to};
}

export type PlannerState = ReturnType<typeof usePlanner>;

export function useMapPicker(enabled: boolean, select: (point: GeoPoint | null) => void) {
  const pick = useEffectEvent((x: number, z: number) => {
    const point = roundPoint(delhiToGeo(x, z));
    select(inPilot(point) ? point : null);
  });
  useEffect(() => {
    if (!enabled) return;
    useDelhiMapStore.setState({ pickGround: (x, z) => pick(x, z) });
    return () => {
      useDelhiMapStore.setState({ pickGround: undefined });
    };
  }, [enabled]);
}
