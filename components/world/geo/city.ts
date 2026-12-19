/**
 * What the geography renderer needs to know about a city: where its assets
 * are, its projection, the camera's home view and which features are drawn.
 * The assets themselves come from scripts/geo (one config per city there).
 */
import { DELHI_ORIGIN, delhiToWorld } from "../../../lib/cities/delhi-bounds";
import { mumbaiToWorld } from "../../../lib/cities/mumbai-bounds";
import type { CameraView } from "@/store/geo-scene";

export interface GeoCityView {
  id: "mumbai" | "delhi";
  name: string;
  /** URL folder of the built assets. */
  base: string;
  toWorld(lat: number, lon: number): [number, number];
  /** The overview the camera starts at (and returns to with R). */
  home: CameraView;
  /** Fly in from above on load (skipped with reduced motion). */
  introFlight: boolean;
  maxDistance: number;
  /** Has a half-size ground texture for small screens. */
  smallGround: boolean;
  /** "always" for animated cities; "demand" renders only when something changes. */
  frameloop: "always" | "demand";
  /** Binaries are stored gzip-compressed as <name>.bin.gz (scripts/geo: gzipBinaries). */
  gzipBinaries: boolean;
  /** Full building tiles stream in below this camera distance (world units); farther, the overview shows. */
  nearDistance: number;
  /** At most this many building tiles shown at once. */
  maxTiles: number;
  /** Building colours mixed toward grey by (1 − this). */
  buildingSaturation: number;
  features: {
    /** Sea surface, coast walls and the waterline band on the diorama edge. */
    sea: boolean;
    landmarks: boolean;
    /** Traffic, trains, ferries and aircraft (simulated). */
    life: boolean;
    /** Clouds and rain from the weather. */
    weather: boolean;
    /** Zone heatmap, labels, station pins, fires and wind from the live snapshot. */
    airZones: boolean;
    /** Markers at metro stations. */
    metroStations: boolean;
    /** ClearAir's trip layers from store/plan-store.ts: smog, fog, the route, its pins and stations. */
    air: boolean;
  };
  /** Shown with the map, always visible. */
  attribution: string;
}

export const MUMBAI_VIEW: GeoCityView = {
  id: "mumbai",
  name: "Mumbai",
  base: "/geo/mumbai",
  toWorld: mumbaiToWorld,
  // Seen from over the Arabian Sea looking east: the long north–south city runs
  // across a wide screen, with the western seafront in the foreground.
  home: (() => {
    const [x, z] = mumbaiToWorld(19.075, 72.875);
    return { target: [x, 0, z], distance: 4700, polar: 0.74, azimuth: -1.42 };
  })(),
  introFlight: true,
  maxDistance: 6000,
  smallGround: true,
  frameloop: "always",
  gzipBinaries: false,
  nearDistance: 1000,
  maxTiles: 24,
  buildingSaturation: 1,
  features: { sea: true, landmarks: true, life: true, weather: true, airZones: true, metroStations: false, air: false },
  attribution: "© OpenStreetMap contributors · AWS Terrain Tiles · CAMS / Open-Meteo",
};

export const DELHI_VIEW: GeoCityView = {
  id: "delhi",
  name: "Delhi",
  base: "/geo/delhi",
  toWorld: delhiToWorld,
  // From the south, looking north over Lutyens' Delhi toward Connaught Place.
  home: (() => {
    const [x, z] = delhiToWorld(DELHI_ORIGIN.lat - 0.004, DELHI_ORIGIN.lon - 0.006);
    return { target: [x, 0, z], distance: 1900, polar: 0.62, azimuth: 0.18 };
  })(),
  introFlight: false,
  maxDistance: 6200,
  smallGround: false,
  frameloop: "demand",
  // The whole 10 km area (25 tiles of 2 km) is shown at once: no overview layer.
  gzipBinaries: true,
  nearDistance: Infinity,
  maxTiles: 25,
  buildingSaturation: 0.45,
  features: { sea: false, landmarks: false, life: false, weather: false, airZones: false, metroStations: true, air: true },
  attribution: "© OpenStreetMap contributors · AWS Terrain Tiles",
};


/** The Delhi view for a district pack: same projection as the pilot, its own assets and overview. */
export function delhiPackView(pack: { id: string; asset: string; bounds: { minLat: number; maxLat: number; minLon: number; maxLon: number } }): GeoCityView {
  if (pack.id === "central") return DELHI_VIEW;
  const lat = (pack.bounds.minLat + pack.bounds.maxLat) / 2;
  const lon = (pack.bounds.minLon + pack.bounds.maxLon) / 2;
  const [x, z] = delhiToWorld(lat - 0.004, lon);
  return { ...DELHI_VIEW, base: pack.asset, maxTiles: 36, home: { target: [x, 0, z], distance: 1900, polar: 0.62, azimuth: 0.18 } };
}
