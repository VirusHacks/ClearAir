/**
 * The projection every geography city uses: a local equirectangular plane
 * around the city's origin (error < 0.2 % over a city), 1 world unit = 10 m,
 * +X east, −Z north. Shared by the offline geography pipeline (scripts/geo)
 * and the 3D renderer, so pipeline outputs and live positions line up.
 * Kept dependency-free so Node can run the pipeline scripts directly.
 */

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface GeoOrigin {
  lat: number;
  lon: number;
}

/** World units are metres / METRES_PER_UNIT. */
export const METRES_PER_UNIT = 10;

/** Terrain is drawn 1.5× taller than life so low relief reads at city scale (buildings stay true height). */
export const TERRAIN_EXAGGERATION = 1.5;

const M_PER_DEG_LAT = 110_574;

export interface WorldExtent {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  width: number;
  depth: number;
}

export interface Projection {
  origin: GeoOrigin;
  /** WGS84 → world units [x, z]. */
  toWorld(lat: number, lon: number): [number, number];
  /** World units → WGS84. */
  toGeo(x: number, z: number): { lat: number; lon: number };
  /** The drawn bounds in world units (x east, z south). */
  world: WorldExtent;
}

export function createProjection(origin: GeoOrigin, bounds: GeoBounds): Projection {
  const mPerDegLon = 111_320 * Math.cos((origin.lat * Math.PI) / 180);
  const toWorld = (lat: number, lon: number): [number, number] => [((lon - origin.lon) * mPerDegLon) / METRES_PER_UNIT, (-(lat - origin.lat) * M_PER_DEG_LAT) / METRES_PER_UNIT];
  const toGeo = (x: number, z: number) => ({ lat: origin.lat - (z * METRES_PER_UNIT) / M_PER_DEG_LAT, lon: origin.lon + (x * METRES_PER_UNIT) / mPerDegLon });
  const [minX, minZ] = toWorld(bounds.maxLat, bounds.minLon);
  const [maxX, maxZ] = toWorld(bounds.minLat, bounds.maxLon);
  return { origin, toWorld, toGeo, world: { minX, maxX, minZ, maxZ, width: maxX - minX, depth: maxZ - minZ } };
}

export interface TerrainGrid {
  cols: number;
  rows: number;
  /** World position of sample (0, 0). */
  x0: number;
  z0: number;
  /** World units between samples. */
  cell: number;
  /** Terrain height in decimetres above the city's base level, row-major (rows along z). */
  heights: Int16Array;
}

/** Bilinear terrain height in world units (exaggerated). Used by the pipeline and the renderer alike. */
export function terrainHeight(g: TerrainGrid, x: number, z: number): number {
  const fx = Math.min(g.cols - 1.0001, Math.max(0, (x - g.x0) / g.cell));
  const fz = Math.min(g.rows - 1.0001, Math.max(0, (z - g.z0) / g.cell));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = iz * g.cols + ix;
  const h = g.heights;
  const top = h[i] * (1 - tx) + h[i + 1] * tx;
  const bottom = h[i + g.cols] * (1 - tx) + h[i + g.cols + 1] * tx;
  return ((top * (1 - tz) + bottom * tz) / 10 / METRES_PER_UNIT) * TERRAIN_EXAGGERATION;
}
