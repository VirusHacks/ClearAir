/**
 * Geographic extent of the Mumbai world, shared by the offline geography
 * pipeline (scripts/geo) and the app. The projection itself is the shared one
 * in ./projection.ts; these constants are unchanged since the Mumbai assets
 * were built. Kept dependency-free (apart from ./projection.ts) so Node can
 * run the pipeline scripts directly.
 */
import { createProjection } from "./projection.ts";

export { METRES_PER_UNIT, TERRAIN_EXAGGERATION, terrainHeight, type TerrainGrid } from "./projection.ts";

/** Everything drawn: Greater Mumbai, the harbour, Thane Creek and the mainland edge (Atal Setu landfall). */
export const MUMBAI_GEO_BOUNDS = { minLat: 18.88, maxLat: 19.29, minLon: 72.76, maxLon: 73.05 } as const;

/** Where OSM building footprints are extracted: Greater Mumbai only (the mainland is context). */
export const MUMBAI_BUILDING_BOUNDS = { minLat: 18.88, maxLat: 19.28, minLon: 72.76, maxLon: 73.0 } as const;

/** Projection origin. World units are metres / METRES_PER_UNIT; +X is east, −Z is north. */
export const MUMBAI_ORIGIN = { lat: 19.07, lon: 72.88 } as const;

const P = createProjection(MUMBAI_ORIGIN, MUMBAI_GEO_BOUNDS);

/** Local equirectangular projection (error < 0.2 % over the city): WGS84 → world units. */
export const mumbaiToWorld = P.toWorld;

/** Inverse of mumbaiToWorld. */
export const mumbaiToGeo = P.toGeo;

/** The drawn world in world units (x east, z south). */
export const MUMBAI_WORLD = P.world;
