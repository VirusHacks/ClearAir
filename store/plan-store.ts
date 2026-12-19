"use client";

/**
 * The trip and what the map shows for it. The 3D scene only reads this store.
 *
 * - The trip (from, to, mode, leave time) is remembered on the device
 *   (localStorage), with coordinates rounded to 3 decimals (about 100 m)
 *   before they are kept or sent. GPS origins are never persisted.
 * - The answer comes from /api/trip.
 * - The slider picks "now ↔ later today" (a forecast hour) or "today ↔ a
 *   clean day" (the same view at AQI 50).
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CLEAN_DAY_AQI, CLEAN_DAY_PM25 } from "../lib/design/tokens";
import { TRIP_MODES, type TripMode } from "../lib/plan/config";
import type { FogLevel, TimelineHour, TripAnswer } from "../lib/plan/types";
import type { GeoPoint } from "../types/api";

import { publicPlaces, roundPoint, same } from "../lib/plan/places";
import { nextDeparture } from "../lib/plan/copy";
export { roundPoint } from "../lib/plan/places";

export type Place = "office" | "school" | "home" | `custom-${string}`;
type PlaceBook = {
  places: Partial<Record<Place, GeoPoint>>;
  labels: Partial<Record<Place, string>>;
  recent: string[];
};
export interface TripInput {
  /** A device fix is usable only in memory. Manual pins may be remembered. */
  gps?: boolean;
  purpose?: "school";
  from: GeoPoint | null;
  to: GeoPoint | null;
  mode: TripMode;
  /** ISO time; null = leave now. */
  leaveAt: string | null;
}

/** "later": index into the answer's timeline (0 = now). "clean": 0 = today, 1 = a clean day. */
export interface SliderPosition {
  kind: "later" | "clean";
  index: number;
}

export interface AirView {
  basis: "now" | "forecast" | "clean";
  time: string;
  samples: TimelineHour["samples"];
  worst: TimelineHour["worst"];
  pm25: number | null;
  visibilityM: number | null;
  fogLevel: FogLevel;
}

/** The /api/trip query string, or null until both ends are set. */
export function tripQuery(t: TripInput, fixture?: string | null): string | null {
  if (!t.from || !t.to) return null;
  const f = roundPoint(t.from);
  const to = roundPoint(t.to);
  const q = new URLSearchParams({ from: `${f.lat},${f.lon}`, to: `${to.lat},${to.lon}`, mode: t.mode });
  if (t.leaveAt) q.set("leave", t.leaveAt);
  if (t.purpose) q.set("purpose", t.purpose);
  if (fixture) q.set("fixture", fixture);
  return q.toString();
}

const point = (raw: string | null): GeoPoint | null => {
  const m = raw ? /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(raw.trim()) : null;
  return m ? roundPoint({ lat: Number(m[1]), lon: Number(m[2]) }) : null;
};

/** Manual links work on both planner entry points. */
export function tripFromParams(params: URLSearchParams): { trip: Partial<TripInput>; fixture: string | null } | null {
  const from = point(params.get("from"));
  const to = point(params.get("to"));
  if (!from || !to) return null;
  const mode = params.get("mode");
  const trip: Partial<TripInput> = { from, to, ...((TRIP_MODES as readonly string[]).includes(mode ?? "") ? { mode: mode as TripMode } : {}) };
  if (params.get("purpose") === "school") trip.purpose = "school";
  const leave = params.get("leave");
  if (leave && /^\d{4}-\d{2}-\d{2}T/.test(leave) && Number.isFinite(Date.parse(leave))) {
    trip.leaveAt = new Date(leave).toISOString();
  }
  return { trip, fixture: params.get("fixture") };
}

/** What the scene draws for a slider position. */
export function airView(answer: TripAnswer | null, slider: SliderPosition): AirView | null {
  if (!answer || answer.timeline.length === 0) return null;
  const now = answer.timeline[0];
  const view = (h: TimelineHour): AirView => ({ basis: h.basis, time: h.time, samples: h.samples, worst: h.worst, pm25: h.pm25, visibilityM: h.visibilityM, fogLevel: h.fogLevel });
  if (slider.kind === "clean") {
    if (slider.index < 1 || !now.worst || now.pm25 === null) return view(now);
    // The same view at AQI 50: an illustration of a clean day, not a forecast. Fog stays as it is.
    return {
      ...view(now),
      basis: "clean",
      samples: now.samples.map(() => ({ aqi: CLEAN_DAY_AQI, pm25: CLEAN_DAY_PM25 })),
      worst: { aqi: CLEAN_DAY_AQI, category: "Good" },
      pm25: CLEAN_DAY_PM25,
    };
  }
  return view(answer.timeline[Math.max(0, Math.min(answer.timeline.length - 1, Math.round(slider.index)))]);
}

/** Match the UTC hourly forecast used by pointAir, including departures after midnight. */
export function departureSlider(answer: TripAnswer | null): SliderPosition {
  const time = answer?.air.forecastFor;
  if (!answer || !time) return { kind: "later", index: 0 };
  const hour = Math.floor(Date.parse(time) / 3600000);
  const index = answer.timeline.findIndex((h) => h.basis === "forecast" && Math.floor(Date.parse(h.time) / 3600000) === hour);
  return { kind: "later", index: Math.max(0, index) };
}

/** Advice older than this is refreshed when the page is seen again. */
export const FRESH_FOR_MS = 10 * 60_000;

/** Whether returning to the page (or reconnecting) should fetch a new answer. */
export function needsRefresh(s: { status: string; answer: TripAnswer | null }, now = Date.now()): boolean {
  if (s.status === "offline" || s.status === "error") return true;
  return s.status === "ready" && !!s.answer && now - Date.parse(s.answer.generatedAt) > FRESH_FOR_MS;
}

/** Shared transport only. Requesting an option must not touch the active plan. */
export async function fetchTrip(q:string,signal:AbortSignal):Promise<TripAnswer>{
  const res=await fetch(`/api/trip?${q}`,{cache:"no-store",signal});
  if (!res.ok) throw new Error("Trip unavailable");
  const body=await res.json() as TripAnswer;
  if (body.version!==1 || !body.trip || !Array.isArray(body.timeline)) throw new Error("Invalid answer");
  // An explicit departure tomorrow can fall beyond the API's hourly strip.
  // Use the returned route samples and trip-window visibility, never today's readings.
  const time=body.air.forecastFor;
  if(time && departureSlider(body).index===0 && body.timeline.length){
    body.timeline.push({time,basis:"forecast",worst:body.air.worst,
      samples:body.samples.map(({aqi,pm25})=>({aqi,pm25})),pm25:null,
      visibilityM:body.fog.minVisibilityM,fogLevel:body.fog.level});
  }
  return body;
}

interface PlanState extends PlaceBook {
  expiredDeparture:boolean;
  removed: Partial<PlaceBook> | null;
  savePlace(place: Place, end?: "from"|"to", label?:string): void;
  renamePlace(place: Place, label:string):void;
  removePlace(place:Place):void;
  undoRemoval():void;
  rememberPublic(id:string):void;
  forgetRecent(id?:string):void;
  clearPlan(): void;
  disconnect(): void;
  trip: TripInput;
  answer: TripAnswer | null;
  /** "empty": there is no trip to load yet. */
  status: "idle" | "empty" | "loading" | "ready" | "offline" | "error";
  error: string | null;
  /** Development fixture name (from the page URL); the API refuses it outside development. */
  fixture: string | null;
  slider: SliderPosition;
  setTrip(patch: Partial<TripInput>): void;
  setFixture(name: string | null): void;
  setSlider(s: SliderPosition): void;
  load(): Promise<void>;
  /** While open: a departure that passes becomes "leave now", with a notice. */
  expireDeparture():void;
  /** On reopening: a remembered departure moves to the next occurrence of the same IST time. */
  rollDeparture():void;
}

const emptyTrip: TripInput = { from: null, to: null, mode: "metro", leaveAt: null };

export function rememberedPlan({ trip, places, labels, recent }: PlaceBook & {trip:TripInput}) {
  return {
    places, labels, recent,
    trip: {
      ...trip,
      from: !trip.gps && trip.from ? roundPoint(trip.from) : null,
      to: trip.to && roundPoint(trip.to),
    },
  };
}

let inflight: AbortController | null = null;

export const usePlanStore = create<PlanState>()(
  persist(
    (set, get) => ({
      expiredDeparture:false,
      places: {}, labels:{}, recent:[], removed:null,
      savePlace: (place,end="to",label) => {
        const { trip, places,labels } = get();
        const point=trip[end];
        if (!point || (end==="from" && trip.gps)) return;
        const next={ ...places, [place]: roundPoint(point) };
        const purpose=place==="school" ? (same(next.school,trip.to)?"school":undefined) :
          end==="to" && place==="office" ? undefined : trip.purpose;
        set({places:next,labels:label?.trim()?{...labels,[place]:label.trim()}:labels,trip:{...trip,purpose},removed:null});
      },
      renamePlace:(id,label)=>{
        if(get().places[id] && label.trim()) set({labels:{...get().labels,[id]:label.trim()},removed:null});
      },
      removePlace:(id)=>{
        const {places,labels,trip}=get();
        if (!places[id]) return;
        const next={...places},names={...labels};
        delete next[id];
        delete names[id];
        set({places:next,labels:names,removed:{places,labels},
          trip:id==="school" && same(trip.to,places.school) ? {...trip,purpose:undefined}:trip});
      },
      rememberPublic:(id)=>{
        if(!publicPlaces.has(id)) return;
        set({recent:[id,...get().recent.filter(item=>item!==id)].slice(0,6),removed:null});
      },
      forgetRecent:(id)=>{
        const {recent}=get();
        set({recent:id?recent.filter(item=>item!==id):[],removed:{recent}});
      },
      undoRemoval:()=>{
        const {removed,trip,places}=get();
        if (!removed) return;
        const restoreSchool=removed.places?.school && !places.school && same(removed.places.school,trip.to);
        set({...removed,removed:null,trip:restoreSchool?{...trip,purpose:"school"}:trip});
      },
      disconnect: () => {
        inflight?.abort();
        const { from, to } = get().trip;
        if (from && to) set({ answer: null, status: "offline", error: null });
      },
      clearPlan: () => {
        inflight?.abort();
        set({ trip: emptyTrip,expiredDeparture:false, places: {},labels:{},recent:[],removed:null, answer: null, error: null, status: "empty", slider: departureSlider(null) });
      },
      trip: emptyTrip,
      answer: null,
      status: "idle",
      error: null,
      fixture: null,
      slider: { kind: "later", index: 0 },
      setTrip: (patch) =>
        set((s) => ({
          expiredDeparture:false,
          trip: {
            ...s.trip,
            ...("from" in patch ? { gps: false } : {}),
            ...("to" in patch ? { purpose: patch.to && same(roundPoint(patch.to),s.places.school) ? "school" as const : undefined } : {}),
            ...patch,
            ...(patch.from ? { from: roundPoint(patch.from) } : {}),
            ...(patch.to ? { to: roundPoint(patch.to) } : {}),
          },
        })),
      setFixture: (fixture) => set({ fixture }),
      setSlider: (slider) => set({ slider }),
      expireDeparture:()=>{
        const {trip}=get();
        if(trip.leaveAt && !(Date.parse(trip.leaveAt)>Date.now())) {
          set({trip:{...trip,leaveAt:null},expiredDeparture:true});
        }
      },
      rollDeparture:()=>{
        const {trip}=get();
        if(!trip.leaveAt || Date.parse(trip.leaveAt)>Date.now()) return;
        const ist=new Date(Date.parse(trip.leaveAt)+19_800_000).toISOString().slice(11,16);
        set({trip:{...trip,leaveAt:nextDeparture(ist,new Date())}});
      },
      load: async () => {
        inflight?.abort();
        const q = tripQuery(get().trip, get().fixture);
        if (!q) {
          set({ status: "empty", answer: null, error: null });
          return;
        }
        if (typeof navigator !== "undefined" && navigator.onLine === false) return get().disconnect();
        const ctrl = new AbortController();
        inflight = ctrl;
        set({ status: "loading", answer: null, error: null });
        try {
          const body=await fetchTrip(q,ctrl.signal);
          if (ctrl.signal.aborted) return;
          set({ answer: body, status: "ready", slider: departureSlider(body) });
        } catch (err) {
          if (ctrl.signal.aborted) return;
          set({ status: "error", error: err instanceof Error ? err.message : String(err) });
        }
      },
    }),
    {
      name: "clearair-trip",
      version: 1,
      // window.localStorage: on the server there is none (Node 26 has its own localStorage global; not that).
      storage: createJSONStorage(() => window.localStorage),
      // Remember manual pins and saved destinations, never a GPS fix or an answer.
      partialize: (s: PlanState) => rememberedPlan(s),
    },
  ),
);
