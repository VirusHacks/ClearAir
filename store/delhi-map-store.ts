"use client";

/**
 * State the Delhi 3D map needs (store/geo-scene.ts). Delhi has its own store,
 * never Mumbai's: daylight, no air zones or live layers. The trip and its air
 * come from store/plan-store.ts, which the scene only reads.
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
  flyTo: (view) => set({ cameraRequest: { view, nonce: Math.random() } }),
  setAssets: (a) => set((s) => ({ assets: { ...s.assets, ...a } })),
}));
