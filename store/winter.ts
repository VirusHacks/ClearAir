"use client";

/**
 * The winter screens' data: the cold, nearest shelters and warm places for a
 * point (the user's rounded location) or a district. Only the language choice
 * is remembered on the device; points and answers never are.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Lang } from "../lib/cold/copy";
import type { WinterAnswer } from "../lib/cold/handler";
import { districtPoint, winterQuery } from "../lib/cold/winter-ui";
import type { GeoPoint } from "../types/api";

/**
 * "location" is a fix the person shared; "trip" is a trip's start, which may be anywhere;
 * "place" is a named place Ask ClearAir found (a landmark, metro station or district).
 */
export type WinterArea = { kind: "location" } | { kind: "trip" } | { kind: "district"; id: string } | { kind: "place"; name: string };

interface Winter {
  lang: Lang;
  answer: WinterAnswer | null;
  status: "idle" | "loading" | "ready" | "error";
  area: WinterArea | null;
  fixture: string | null;
  setLang(lang: Lang): void;
  setFixture(fixture: string | null): void;
  loadAt(point: GeoPoint): Promise<void>;
  loadTripStart(point: GeoPoint): Promise<void>;
  loadDistrict(id: string): Promise<void>;
  loadPlace(point: GeoPoint, name: string): Promise<void>;
  retry(): Promise<void>;
  clear(): void;
}

let request = 0;
let lastPoint: GeoPoint | null = null;

export const useWinter = create<Winter>()(
  persist(
    (set, get): Winter => {
      async function load(point: GeoPoint, area: WinterArea) {
        const id = ++request;
        const url = winterQuery(point, get().fixture);
        set({ area, status: "loading", answer: null });
        if (!url) {
          set({ status: "error" });
          return;
        }
        try {
          const res = await fetch(url, { cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const answer = (await res.json()) as WinterAnswer;
          if (id === request) set({ answer, status: "ready" });
        } catch {
          if (id === request) set({ status: "error" });
        }
      }
      return {
        lang: "en" as Lang,
        answer: null,
        status: "idle" as const,
        area: null,
        fixture: null,
        setLang: (lang) => set({ lang }),
        setFixture: (fixture) => set({ fixture }),
        loadAt: (point) => {
          lastPoint = point;
          return load(point, { kind: "location" });
        },
        loadTripStart: (point) => {
          lastPoint = point;
          return load(point, { kind: "trip" });
        },
        loadDistrict: (id) => {
          lastPoint = districtPoint(id);
          return load(lastPoint, { kind: "district", id });
        },
        loadPlace: (point, name) => {
          lastPoint = point;
          return load(point, { kind: "place", name });
        },
        retry: async () => {
          const { area } = get();
          if (area && lastPoint) await load(lastPoint, area);
        },
        clear: () => {
          request++;
          lastPoint = null;
          set({ answer: null, status: "idle", area: null });
        },
      };
    },
    {
      name: "clearair-winter",
      version: 1,
      storage: createJSONStorage(() => window.localStorage),
      partialize: (s) => ({ lang: s.lang }),
    },
  ),
);
