/**
 * What the 3D geography renderer (components/world/geo/) reads and writes.
 * Each city keeps its own store (store/mumbai-store.ts, store/delhi-map-store.ts)
 * implementing this, and hands it to the scene: the cities share the
 * renderer, never state.
 */
import type { AirMetric, CityKpis, ZoneAir } from "@/lib/cities/mumbai-air";
import type { LiveSnapshot } from "@/types/live";

export type GeoLayer =
  | "heatmap"
  | "boundaries"
  | "labels"
  | "stations"
  | "fires"
  | "wind"
  | "traffic"
  | "rail"
  | "maritime"
  | "green"
  | "buildings"
  | "weather";

export type GeoLighting = "auto" | "day" | "sunset" | "night";

export type GeoSelection =
  | { kind: "zone"; id: string }
  | { kind: "landmark"; id: string }
  | { kind: "station"; id: string }
  | { kind: "building"; tile: string; index: number; name: string; heightM: number; levels: number; estimated: boolean; type: string; at: [number, number, number] }
  | null;

export interface CameraView {
  target: [number, number, number];
  distance: number;
  polar?: number;
  azimuth?: number;
}

export type ZoomLevel = "city" | "district" | "neighbourhood" | "street";

export interface GeoAssetsProgress {
  loaded: number;
  total: number;
  ready: boolean;
  error: string | null;
}

export interface GeoSceneState {
  mode: "live" | "history" | "demo";
  metric: AirMetric;
  lighting: GeoLighting;
  layers: Record<GeoLayer, boolean>;
  /** Live snapshot of the city (stations, fires, weather). */
  live: LiveSnapshot | null;
  /** Per-zone values for the heatmap; empty for cities without zones. */
  zones: Record<string, ZoneAir>;
  kpis: CityKpis;
  selection: GeoSelection;
  hoverZone: string | null;
  cameraRequest: { view: CameraView; nonce: number } | null;
  /** Simulation clock (ms since epoch) driving lights, trains and traffic; 0 = now. */
  clock: number;
  /** Height occupied by the trip card and attribution in CSS pixels. */
  bottomInset?: number;
  framePilot?: boolean;
  pickGround?: (x: number, z: number) => void;
  select(s: GeoSelection): void;
  setHoverZone(id: string | null): void;
  setZoomLevel(z: ZoomLevel): void;
  /** Ask the camera to move (smoothly, or a cut under reduced motion). */
  flyTo(view: CameraView): void;
  setAssets(a: Partial<GeoAssetsProgress>): void;
}

/** The part of a zustand hook the renderer uses (any city store with GeoSceneState fits). */
export interface GeoStore {
  <U>(selector: (s: GeoSceneState) => U): U;
  getState(): GeoSceneState;
}

/** Lighting actually shown: "auto" follows India time (IST). */
export function resolveLighting(mode: GeoLighting, clock: number): Exclude<GeoLighting, "auto"> {
  if (mode !== "auto") return mode;
  const h = (new Date(clock).getUTCHours() + 5.5 + new Date(clock).getUTCMinutes() / 60) % 24;
  if (h >= 6.5 && h < 17.5) return "day";
  if (h >= 17.5 && h < 19.2) return "sunset";
  if (h >= 5.6 && h < 6.5) return "sunset";
  return "night";
}
