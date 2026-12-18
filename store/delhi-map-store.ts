"use client";

/**
 * State the Delhi 3D map needs (store/geo-scene.ts). Delhi has its own store,
 * never Mumbai's. In Stage 3 the map shows geography only: no air zones,
 * no live layers, daylight. The trip and the air arrive in later stages
 * (store/plan-store.ts), which the scene will read, never write.
 */
import { create } from "zustand";
import { cityKpis } from "@/lib/cities/mumbai-air";
import type { GeoAssetsProgress, GeoLayer, GeoSceneState } from "./geo-scene";

export interface DelhiMapState extends GeoSceneState {
  assets: GeoAssetsProgress;
}

const LAYERS: Record<GeoLayer, boolean> = {
  heatmap: false,
  boundaries: false,
  labels: false,
  stations: false,
  fires: false,
  wind: false,
  traffic: false,
  rail: true,
  maritime: false,
  green: true,
  buildings: true,
  weather: false,
};

export const useDelhiMapStore = create<DelhiMapState>()((set) => ({
  mode: "live",
  metric: "aqi",
  lighting: "day",
  layers: LAYERS,
  live: null,
  zones: {},
  kpis: cityKpis({}),
  selection: null,
  hoverZone: null,
  cameraRequest: null,
  clock: 0,
  assets: { loaded: 0, total: 1, ready: false, error: null },
  select: (selection) => set({ selection }),
  setHoverZone: (hoverZone) => set({ hoverZone }),
  setZoomLevel: () => undefined,
  setAssets: (a) => set((s) => ({ assets: { ...s.assets, ...a } })),
}));
