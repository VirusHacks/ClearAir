/**
 * Mumbai: the original Aura city. These are exactly the constants and
 * behaviour the pipeline had before it became city-agnostic (tested in
 * cities.test.ts), so a rebuild reproduces public/geo/mumbai/.
 */
import { MUMBAI_ZONES } from "../../../data/mumbai-zones.ts";
import { MUMBAI_BUILDING_BOUNDS as BB, MUMBAI_GEO_BOUNDS as B, MUMBAI_ORIGIN } from "../../../lib/cities/mumbai-bounds.ts";
import { createProjection } from "../../../lib/cities/projection.ts";
import type { GeoCityConfig, LandmarkSpec, MaritimeRouteSpec, RouteDef } from "./types.ts";

const bbox = (b: { minLat: number; minLon: number; maxLat: number; maxLon: number }) => `${b.minLat},${b.minLon},${b.maxLat},${b.maxLon}`;
const FULL = bbox(B);

const LAYERS: Record<string, string> = {
  coastline: `way["natural"="coastline"](${FULL});`,
  water: `(
    way["natural"="water"](${FULL}); relation["natural"="water"](${FULL});
    way["waterway"="riverbank"](${FULL}); way["landuse"="reservoir"](${FULL}); relation["landuse"="reservoir"](${FULL});
    way["landuse"="basin"](${FULL});
  );`,
  rivers: `way["waterway"~"^(river|canal|stream)$"](${FULL});`,
  green: `(
    way["leisure"~"^(park|garden|golf_course|pitch|stadium|playground|nature_reserve)$"](${FULL});
    relation["leisure"~"^(park|garden|golf_course|nature_reserve)$"](${FULL});
    way["landuse"~"^(forest|grass|recreation_ground|meadow|cemetery|village_green|farmland|orchard)$"](${FULL});
    relation["landuse"~"^(forest|grass|recreation_ground|meadow)$"](${FULL});
    way["natural"~"^(wood|wetland|scrub|grassland|beach|sand|heath)$"](${FULL});
    relation["natural"~"^(wood|wetland|scrub|beach)$"](${FULL});
    relation["boundary"="protected_area"](${FULL}); relation["boundary"="national_park"](${FULL});
  );`,
  landuse: `(
    way["landuse"~"^(industrial|commercial|retail|railway|port|construction|brownfield|military|landfill)$"](${FULL});
    relation["landuse"~"^(industrial|commercial|retail|port|military|landfill)$"](${FULL});
    way["aeroway"~"^(aerodrome|runway|taxiway|apron|terminal)$"](${FULL});
    relation["aeroway"="aerodrome"](${FULL});
  );`,
  roads: `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link)$"](${FULL});`,
  minorRoads: `way["highway"~"^(residential|unclassified|tertiary_link|living_street)$"](${bbox(BB)});`,
  rail: `(
    way["railway"~"^(rail|subway|light_rail|monorail|narrow_gauge)$"](${FULL});
  );`,
  stations: `(
    node["railway"~"^(station|halt)$"](${FULL});
    node["public_transport"="station"](${FULL});
  );`,
  places: `node["place"~"^(suburb|neighbourhood|quarter)$"](${FULL});`,
  landmarks: `(
    nwr["name"~"Gateway of India|Taj Mahal Palace|Chhatrapati Shivaji Maharaj Terminus|Churchgate|Crawford Market|Haji Ali|Mahalaxmi Race|Bandra Fort|Bandra-Worli Sea Link|Rajiv Gandhi Sea Link|Shivaji Park|Mount Mary|Siddhivinayak|Wankhede|Rajabai|Bombay Stock Exchange|Flora Fountain|Hutatma Chowk|Asiatic Society|Atal Setu|Mumbai Trans Harbour|Antilia|Global Vipassana|Juhu Beach|Powai Lake|Vihar Lake|Tulsi Lake|Indian Institute of Technology Bombay|Kanheri|Nehru Science|Dharavi|Bhabha Atomic|Elephanta|Marine Drive|Girgaon Chowpatty|Hiranandani|Palladium|World One|Nariman Point|Air India Building|Mumbai Port|Ballard Estate|Sassoon Dock|Colaba Causeway|Prince of Wales|Chhatrapati Shivaji Maharaj Vastu|Mumbai University|Jio World|Phoenix|Mahim Fort|Worli Fort|Afghan Church|Bombay High Court|Mantralaya|Oval Maidan|Azad Maidan|Brabourne"](${FULL});
  );`,
};

const ROUTES: RouteDef[] = [
  { id: "western", name: "Western line", line: "Churchgate – Dahisar", kind: "suburban", color: "#d9573b", from: "Churchgate", to: "Dahisar" },
  { id: "central", name: "Central line", line: "CSMT – Thane", kind: "suburban", color: "#d8a32b", from: "Mumbai CSMT", to: "Thane" },
  { id: "harbour", name: "Harbour line", line: "CSMT – Vashi", kind: "suburban", color: "#3a7fc2", from: "Mumbai CSMT", to: "Vashi" },
];

const LANDMARKS: LandmarkSpec[] = [
  { id: "gateway", name: "Gateway of India", match: /^Gateway of India$/i, fallback: [18.922, 72.8347], kind: "gateway", zone: "mum-colaba", description: "Basalt arch on the Apollo Bunder waterfront (1924); ferries leave for Elephanta from the jetties beside it." },
  { id: "taj", name: "Taj Mahal Palace", match: /Taj Mahal Palace/i, fallback: [18.9217, 72.8332], kind: "taj", zone: "mum-colaba", description: "Indo-Saracenic hotel (1903) facing the harbour, with its red central dome." },
  { id: "csmt", name: "Chhatrapati Shivaji Maharaj Terminus", match: /^Chhatrapati Shivaji Maharaj Terminus$|^CSMT$|^Chhatrapati Shivaji Terminus$/i, fallback: [18.9398, 72.8355], kind: "csmt", zone: "mum-fort", description: "Victorian Gothic railway terminus (1888), a UNESCO World Heritage Site and the Central and Harbour lines' southern end." },
  { id: "churchgate", name: "Churchgate station", match: /^Churchgate$/i, fallback: [18.9353, 72.8274], kind: "station", zone: "mum-churchgate", description: "Southern terminus of the Western line." },
  { id: "crawford", name: "Crawford Market", match: /Crawford Market|Mahatma Jyotiba Phule Mandai/i, fallback: [18.9474, 72.8342], kind: "market", zone: "mum-fort", description: "Norman-Gothic covered market (1869) for fruit, vegetables and wholesale goods." },
  { id: "marine-drive", name: "Marine Drive", match: /^Marine Drive$/i, fallback: [18.9432, 72.8231], kind: "promenade", zone: "mum-marine-lines", description: "3.6 km seafront boulevard around Back Bay; its street lights form the Queen's Necklace at night." },
  { id: "nariman", name: "Nariman Point", match: /^Nariman Point$/i, fallback: [18.9256, 72.8242], kind: "skyline", zone: "mum-churchgate", description: "Office towers on reclaimed land at the southern tip of Marine Drive." },
  { id: "haji-ali", name: "Haji Ali Dargah", match: /Haji Ali Dargah|^Haji Ali$/i, fallback: [18.9827, 72.8089], kind: "haji-ali", zone: "mum-mahalaxmi", description: "Mosque and tomb (1431) on an islet, reached by a causeway that floods at high tide." },
  { id: "racecourse", name: "Mahalaxmi Racecourse", match: /Mahalaxmi Race/i, fallback: [18.9822, 72.8197], kind: "racecourse", zone: "mum-mahalaxmi", description: "Oval racecourse (1883) and one of the largest open spaces in South Mumbai." },
  { id: "sealink", name: "Bandra–Worli Sea Link", match: /Rajiv Gandhi Sea Link|Bandra.Worli Sea Link/i, fallback: [19.0365, 72.8173], kind: "sealink", zone: "mum-worli", description: "5.6 km cable-stayed bridge across Mahim Bay (2009) linking Worli and Bandra." },
  { id: "bandra-fort", name: "Bandra Fort", match: /Bandra Fort|Castella de Aguada/i, fallback: [19.0418, 72.8186], kind: "fort", zone: "mum-bandra", description: "Portuguese watch fort (1640) at Land's End overlooking the Sea Link." },
  { id: "shivaji-park", name: "Shivaji Park", match: /^Shivaji Park$/i, fallback: [19.0269, 72.8384], kind: "park", zone: "mum-dadar", description: "Large public ground in Dadar, the city's cricket nursery." },
  { id: "dadar", name: "Dadar station", match: /^Dadar$/i, fallback: [19.0186, 72.843], kind: "station", zone: "mum-dadar", description: "Interchange between the Western and Central lines, one of the busiest stations in the network." },
  { id: "juhu", name: "Juhu Beach", match: /^Juhu Beach$/i, fallback: [19.0988, 72.8265], kind: "beach", zone: "mum-juhu", description: "6 km beach on the Arabian Sea." },
  { id: "airport", name: "CSMI Airport Terminal 2", match: /Terminal 2|T2/i, fallback: [19.0988, 72.8742], kind: "airport", zone: "mum-airport", description: "Chhatrapati Shivaji Maharaj International Airport: Terminal 2 and the crossing runways 09/27 and 14/32." },
  { id: "bkc", name: "Bandra Kurla Complex", match: /^Bandra Kurla Complex$/i, fallback: [19.0662, 72.8679], kind: "skyline", zone: "mum-bkc", description: "Planned business district with banks, consulates and the Jio World Centre." },
  { id: "powai", name: "Powai Lake", match: /^Powai Lake$/i, fallback: [19.1265, 72.9054], kind: "lake", zone: "mum-powai", description: "Artificial lake (1891) between IIT Bombay and Hiranandani Gardens." },
  { id: "iitb", name: "IIT Bombay", match: /Indian Institute of Technology Bombay|^IIT Bombay$/i, fallback: [19.1334, 72.9133], kind: "campus", zone: "mum-powai", description: "Indian Institute of Technology Bombay campus on the shore of Powai Lake." },
  { id: "vihar", name: "Vihar Lake", match: /^Vihar Lake$/i, fallback: [19.1545, 72.9082], kind: "lake", zone: "mum-sgnp", description: "Reservoir (1860) inside the national park supplying part of the city's water." },
  { id: "tulsi", name: "Tulsi Lake", match: /^Tulsi Lake$/i, fallback: [19.1909, 72.9142], kind: "lake", zone: "mum-sgnp", description: "Reservoir in Sanjay Gandhi National Park." },
  { id: "kanheri", name: "Kanheri Caves", match: /Kanheri/i, fallback: [19.2081, 72.9067], kind: "heritage", zone: "mum-sgnp", description: "Buddhist rock-cut caves (1st century BCE onward) in the national park's hills." },
  { id: "atal-setu", name: "Atal Setu", match: /^Atal Setu$/i, fallback: [18.9966, 72.9255], kind: "bridge", zone: "mum-sewri", description: "21.8 km Mumbai Trans Harbour Link from Sewri to Nhava Sheva (2024)." },
  { id: "worli", name: "Worli skyline", match: /^World One$|^Palais Royale$/i, fallback: [19.0055, 72.8236], kind: "skyline", zone: "mum-lower-parel", description: "Worli and Lower Parel supertall residential towers." },
  { id: "port", name: "Mumbai Port", match: /^Mumbai Port$|^Mumbai Port Trust$|^Indira Dock$/i, fallback: [18.948, 72.8445], kind: "port", zone: "mum-mazgaon", description: "Indira and Victoria docks on the harbour side of the island." },
  { id: "wankhede", name: "Wankhede Stadium", match: /^Wankhede/i, fallback: [18.9389, 72.8258], kind: "stadium", zone: "mum-churchgate", description: "International cricket stadium near Marine Drive." },
  { id: "trombay", name: "Trombay industrial area", match: /Bhabha Atomic Research Centre|^BARC$/i, fallback: [19.0118, 72.9218], kind: "industrial", zone: "mum-trombay", description: "Refineries, fertiliser plants and the BARC campus on the Trombay peninsula. Facilities are shown as land use only; no emissions are assigned to them." },
];

const MARITIME: MaritimeRouteSpec[] = [
    { id: "ferry-elephanta", kind: "ferry", name: "Gateway – Elephanta ferry", from: [18.9215, 72.8362], to: [18.9615, 72.9285] },
    { id: "ferry-mandwa", kind: "ferry", name: "Gateway – Mandwa ferry (leaves the map)", from: [18.9215, 72.8362], to: [18.885, 72.875] },
    { id: "cargo-port", kind: "cargo", name: "Cargo ship to Indira Dock", from: [18.89, 72.88], to: [18.945, 72.852] },
    { id: "tanker-jnpt", kind: "cargo", name: "Tanker in the harbour channel", from: [18.95, 72.95], to: [18.9, 72.87] },
    { id: "fishing-versova", kind: "fishing", name: "Versova fishing boats", from: [19.135, 72.808], to: [19.12, 72.79] },
    { id: "fishing-sassoon", kind: "fishing", name: "Sassoon Dock fishing boats", from: [18.912, 72.828], to: [18.9, 72.81] },
    { id: "fishing-worli", kind: "fishing", name: "Worli Koliwada boats", from: [19.025, 72.814], to: [19.02, 72.795] },
];

export const MUMBAI_GEO: GeoCityConfig = {
  id: "mumbai",
  name: "Mumbai",
  bounds: B,
  buildingBounds: BB,
  origin: MUMBAI_ORIGIN,
  projection: createProjection(MUMBAI_ORIGIN, B),
  cacheDir: ".cache/geo/mumbai",
  outDir: "public/geo/mumbai",
  groundRows: 4096,
  smallGround: true,
  groundSaturation: 1,
  terrainBase: "sea-level",
  buildingTileDeg: 0.04,
  tileUnits: 400,
  overviewBuildings: true,
  compactIndices: false,
  gzipBinaries: false,
  clipLinesToBounds: false,
  layers: LAYERS,
  pointLayers: ["stations", "places"],
  features: {
    coast: true,
    maritime: { routes: MARITIME, anchorages: [[18.93, 72.865], [18.915, 72.86], [18.945, 72.88], [18.96, 72.9], [18.905, 72.885]] },
    landmarks: LANDMARKS,
    transitRoutes: { suburban: ROUTES },
    specialLighting: { necklace: /^Marine Drive$|Netaji Subhash/i, seaLink: /Sea Link/i },
    zones: { anchors: MUMBAI_ZONES, reachUnits: 380 },
    trees: true,
    rooftopTanks: true,
    minorStreetMeshes: true,
    undergroundMetro: false,
    highlightSchoolsAndOffices: false,
  },
  attribution: [
    "© OpenStreetMap contributors (ODbL): coastline, roads, rail, buildings, land use, places",
    "Terrain: AWS Terrain Tiles (Mapzen terrarium; SRTM and other public sources)",
  ],
};
