/**
 * What the geography pipeline (fetch-sources.ts, build-assets.ts) needs to
 * know about a city. Everything city-specific lives in one file per city in
 * this folder; the scripts themselves are city-agnostic. A feature that is
 * absent is not built, and its output file is written empty so the renderer
 * can load every city the same way.
 */
import type { GeoBounds, GeoOrigin, Projection } from "../../../lib/cities/projection.ts";

export interface LandmarkSpec {
  id: string;
  name: string;
  match: RegExp;
  /** [lat, lon] used when no OSM object matches within 2 km. */
  fallback: [number, number];
  kind: string;
  zone: string;
  description: string;
}

export interface RouteDef {
  id: string;
  name: string;
  line: string;
  kind: "suburban" | "metro" | "monorail";
  color: string;
  from: string;
  to: string;
}

export interface MaritimeRouteSpec {
  id: string;
  kind: "ferry" | "cargo" | "fishing";
  name: string;
  from: [number, number];
  to: [number, number];
}

export interface GeoCityConfig {
  id: string;
  name: string;
  /** Everything drawn (and the Overpass box for every layer but minor roads and buildings). */
  bounds: GeoBounds;
  /** Where building footprints and minor streets are extracted. */
  buildingBounds: GeoBounds;
  origin: GeoOrigin;
  projection: Projection;
  /** Raw downloads, relative to the repo root (git-ignored). */
  cacheDir: string;
  /** Built assets, relative to the repo root. */
  outDir: string;
  /** Rows of the land-cover raster (ground.png). */
  groundRows: number;
  /** Also write ground-2k.png at half size for small screens. */
  smallGround: boolean;
  /** Land-cover colours are mixed toward grey by (1 − this); 1 keeps them as they are. */
  groundSaturation: number;
  /**
   * Terrain heights above sea level (coastal cities, where the sea is drawn at
   * 0) or above the area's lowest point (inland cities: Delhi is ~200 m up).
   */
  terrainBase: "sea-level" | "lowest-point";
  /** Size of the square Overpass building tiles, degrees. */
  buildingTileDeg: number;
  /** Size of the square building tiles the renderer streams, world units. */
  tileUnits: number;
  /** Also write a merged overview of large and tall buildings, shown when tiles are not loaded. */
  overviewBuildings: boolean;
  /** 16-bit triangle indices wherever a mesh has fewer than 65,536 vertices (else 32-bit). */
  compactIndices: boolean;
  /** Write binaries gzip-compressed, as <name>.bin.gz (the browser unpacks them). */
  gzipBinaries: boolean;
  /** Cut roads, rail and rivers at the edge of `bounds` (else ways crossing it are kept whole). */
  clipLinesToBounds: boolean;
  /** Overpass query bodies, by layer name. */
  layers: Record<string, string>;
  /** Layers fetched with `out body qt` (points) instead of `out body geom qt`. */
  pointLayers: string[];
  features: {
    /** Land and sea from the OSM coastline: shore field, sea surface, coast walls. */
    coast: boolean;
    /** Water-only ship and ferry paths, and anchored ships. */
    maritime: { routes: MaritimeRouteSpec[]; anchorages: [number, number][] } | null;
    /** Procedural landmarks, positioned from OSM where it has them. */
    landmarks: LandmarkSpec[] | null;
    /** Animated trains on named suburban routes and metro lines, plus traffic lanes. */
    transitRoutes: { suburban: RouteDef[] } | null;
    /** Named promenades lit densely at night (with palms) and bridges drawn as landmarks. */
    specialLighting: { necklace: RegExp; seaLink: RegExp } | null;
    /** Air-quality zones: a land-only Voronoi of these anchors, out to `reachUnits`. */
    zones: { anchors: readonly { id: string; name: string; lat: number; lon: number }[]; reachUnits: number } | null;
    /** Illustrative trees from land use. */
    trees: boolean;
    /** Rooftop water tanks on low and mid-rise roofs. */
    rooftopTanks: boolean;
    /** Minor streets as 3D ribbons in the building tiles (else only painted on the ground). */
    minorStreetMeshes: boolean;
    /** Underground metro drawn at street level in its own style (else tunnels are left out). */
    undergroundMetro: boolean;
    /** Schools and offices get their own building styles, for a light highlight. */
    highlightSchoolsAndOffices: boolean;
  };
  /** Credits written to meta.json and shown with the map. */
  attribution: string[];
}
