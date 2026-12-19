/**
 * Delhi pilot area: central Delhi, about 10 × 10 km (lib/cities/delhi-bounds.ts).
 * Inland, so no coast, sea or ships; the Yamuna is drawn as water on the
 * ground. Terrain is measured from the area's lowest point. Quieter colours
 * than Mumbai, so the air drawn over it stands out. Metro lines (most of them
 * underground here) and stations, schools and offices are kept.
 */
import { DELHI_GEO_BOUNDS as B, DELHI_ORIGIN } from "../../../lib/cities/delhi-bounds.ts";
import { createProjection, type GeoBounds } from "../../../lib/cities/projection.ts";
import type { GeoCityConfig } from "./types.ts";

const layersFor = (b: GeoBounds): Record<string, string> => {
const BOX = `${b.minLat},${b.minLon},${b.maxLat},${b.maxLon}`;
return {
  water: `(
    way["natural"="water"](${BOX}); relation["natural"="water"](${BOX});
    way["waterway"="riverbank"](${BOX}); way["landuse"="reservoir"](${BOX}); relation["landuse"="reservoir"](${BOX});
    way["landuse"="basin"](${BOX});
  );`,
  rivers: `way["waterway"~"^(river|canal|stream|drain)$"](${BOX});`,
  green: `(
    way["leisure"~"^(park|garden|golf_course|pitch|stadium|playground|nature_reserve)$"](${BOX});
    relation["leisure"~"^(park|garden|golf_course|nature_reserve)$"](${BOX});
    way["landuse"~"^(forest|grass|recreation_ground|meadow|cemetery|village_green|farmland|orchard)$"](${BOX});
    relation["landuse"~"^(forest|grass|recreation_ground|meadow)$"](${BOX});
    way["natural"~"^(wood|wetland|scrub|grassland|sand|heath)$"](${BOX});
    relation["natural"~"^(wood|wetland|scrub)$"](${BOX});
  );`,
  landuse: `(
    way["landuse"~"^(industrial|commercial|retail|railway|construction|brownfield|military|landfill)$"](${BOX});
    relation["landuse"~"^(industrial|commercial|retail|military)$"](${BOX});
  );`,
  roads: `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link)$"](${BOX});`,
  minorRoads: `way["highway"~"^(residential|unclassified|tertiary_link|living_street)$"](${BOX});`,
  rail: `way["railway"~"^(rail|subway|light_rail|narrow_gauge)$"](${BOX});`,
  stations: `(
    node["railway"~"^(station|halt)$"](${BOX});
    node["public_transport"="station"](${BOX});
  );`,
  /** Campuses: buildings inside them are highlighted as schools. */
  schools: `nwr["amenity"~"^(school|college|university|kindergarten)$"](${BOX});`,
};
};

/**
 * One Delhi area: the pilot, or a district pack. Every area shares the pilot's
 * origin, so trip lines, stations and air drawn in world units line up in any pack.
 */
export function delhiArea(id: string, name: string, b: GeoBounds): GeoCityConfig {
  return {
  id,
  name,
  bounds: b,
  buildingBounds: b,
  origin: DELHI_ORIGIN,
  projection: createProjection(DELHI_ORIGIN, b),
  cacheDir: `.cache/geo/${id}`,
  outDir: `public/geo/${id}`,
  groundRows: 2048,
  smallGround: false,
  groundSaturation: 0.55,
  terrainBase: "lowest-point",
  buildingTileDeg: 0.04,
  // Small tiles fit 16-bit indices and stream in small pieces; the whole area is
  // shown at once, so no separate overview is needed. Compressed to stay under 5 MB.
  tileUnits: 200,
  overviewBuildings: false,
  compactIndices: true,
  gzipBinaries: true,
  // An inland box: lines stop at its edge instead of hanging off the map.
  clipLinesToBounds: true,
  layers: layersFor(b),
  pointLayers: ["stations"],
  features: {
    coast: false,
    maritime: null,
    landmarks: null,
    transitRoutes: null,
    specialLighting: null,
    zones: null,
    trees: true,
    rooftopTanks: false,
    minorStreetMeshes: true,
    undergroundMetro: true,
    highlightSchoolsAndOffices: true,
  },
  attribution: [
    "© OpenStreetMap contributors (ODbL): roads, rail and metro, buildings, schools, land use, water",
    "Terrain: AWS Terrain Tiles (Mapzen terrarium; SRTM and other public sources)",
  ],
  };
}

export const DELHI_GEO: GeoCityConfig = delhiArea("delhi", "Delhi", B);

/** District packs built so far (lib/cities/district-packs.ts lists them for the app). */
export const DELHI_DISTRICT_PACKS: Record<string, GeoCityConfig> = {
  // A smaller ground texture keeps a district pack under 5 MB.
  "delhi-east-delhi": { ...delhiArea("delhi-east-delhi", "East Delhi", { minLat: 28.576, maxLat: 28.674, minLon: 77.235, maxLon: 77.342 }), groundRows: 1536 },
};
