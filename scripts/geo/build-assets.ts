/**
 * Step 2 of the geography pipeline: turns a city's raw downloads (its cache
 * folder, filled by fetch-sources.ts) into the compact assets the 3D world
 * loads from public/geo/<city>/.
 *
 *   node scripts/geo/build-assets.ts <city>
 *
 * Every output uses the city's projection (lib/cities/projection.ts: local
 * equirectangular, 1 world unit = 10 m, +X east, −Z north), so coastline,
 * roads, rail, buildings, zones, stations and user positions all line up.
 * What is built depends on the city's features (scripts/geo/cities/): a
 * feature that is off still writes its file, empty, so every city loads the
 * same way.
 *
 * Outputs
 *   meta.json          extents, raster sizes, tile index, attribution, counts
 *   ground.png         land-cover colours (RGB); ground-2k.png at half size for small screens
 *   shore.png          signed distance to the coastline (land > 128), drives the land edge and sea shading
 *   zones.png          zone index per 80 m cell (land-only Voronoi of the zone anchors)
 *   terrain.bin        terrain heights (decimetres) every 100 m
 *   coast.bin          diorama edge walls along the coastline
 *   roads.bin          major road ribbons (+ bridge piers, street lights)
 *   rail.bin           rail and metro track ribbons (+ viaduct piers)
 *   lakes.bin          lake surfaces at their own level
 *   buildings-far.bin  large / tall buildings for the city overview, split per tile
 *   tiles/*.bin        full building footprints, minor streets, rooftop tanks and trees per 4 km tile
 *   trees-far.bin      sparse canopy for the overview
 *   zones.json, transit.json, landmarks.json, maritime.json
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { ShapeUtils, Vector2 } from "three";
import { packGeoBin } from "../../lib/cities/geo-bin.ts";
import { METRES_PER_UNIT, TERRAIN_EXAGGERATION, terrainHeight, type TerrainGrid } from "../../lib/cities/projection.ts";
import { cityFromArgs } from "./cities/index.ts";
import { clipWaysToBounds } from "./lib/clip.ts";
import { BuildingMesh, Buf, RibbonMesh } from "./lib/mesh.ts";
import {
  areaRings,
  centroid,
  hash01,
  lineLength,
  loadElements,
  parseLevels,
  parseMetres,
  pointInRing,
  setProjection,
  signedArea,
  simplifyLine,
  simplifyRing,
  toWorld,
  type OsmElement,
  type OsmNode,
  type OsmWay,
  type V2,
} from "./lib/osm.ts";
import { decodePng, encodePng } from "./lib/png.ts";
import { Grid, contourRings, distanceField } from "./lib/raster.ts";

const CITY = cityFromArgs();
const F = CITY.features;
const GB = CITY.bounds;
const W = CITY.projection.world;
const project = CITY.projection.toWorld;
const toGeo = CITY.projection.toGeo;
setProjection(project);

const ROOT = process.cwd();
const CACHE = join(ROOT, CITY.cacheDir);
const OUT = join(ROOT, CITY.outDir);
const t0 = Date.now();
const log = (msg: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);

// Never delete a city's built assets when its downloads are not here to rebuild them.
if (!existsSync(CACHE) || !existsSync(join(CACHE, "terrain"))) {
  console.error(`${CACHE} is missing or incomplete: run node scripts/geo/fetch-sources.ts ${CITY.id} first. ${CITY.outDir} was left untouched.`);
  process.exit(1);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "tiles"), { recursive: true });

const write = (name: string, data: Uint8Array | Buffer | string) => {
  // Cities with a tight size budget ship their binaries gzip-compressed (<name>.bin.gz).
  if (CITY.gzipBinaries && name.endsWith(".bin") && typeof data !== "string") {
    const gz = gzipSync(data, { level: 9 });
    writeFileSync(join(OUT, `${name}.gz`), gz);
    return gz.byteLength;
  }
  writeFileSync(join(OUT, name), data);
  return typeof data === "string" ? Buffer.byteLength(data) : data.byteLength;
};
/** Triangle indices: 16-bit when the city asks for compact indices and they fit, else as built (32-bit). */
const indices = (a: Uint32Array): Uint32Array | Uint16Array => {
  if (!CITY.compactIndices) return a;
  let max = 0;
  for (const v of a) if (v > max) max = v;
  return max < 65536 ? Uint16Array.from(a) : a;
};
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const json = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === "number" ? round(x, 2) : x));

// ─── Ground raster ────────────────────────────────────────────────────────────
const GROUND_H = CITY.groundRows;
const CELL = W.depth / GROUND_H;
const GROUND_W = Math.ceil(W.width / CELL);
const G = new Grid(GROUND_W, GROUND_H, W.minX, W.minZ, CELL);
log(`ground raster ${GROUND_W}×${GROUND_H} @ ${CELL.toFixed(3)} units (${(CELL * METRES_PER_UNIT).toFixed(1)} m)`);

const layer = (name: string) => loadElements(join(CACHE, `${name}.json`));
/** Line layers (roads, rail, rivers), cut at the city's edge where it asks for that. */
const lineLayer = (name: string) => (CITY.clipLinesToBounds ? clipWaysToBounds(layer(name), GB) : layer(name));

// ─── 1. Land / sea from the OSM coastline ─────────────────────────────────────
// Coastline ways have land on the left. Rasterise them as a barrier, split the
// rest of the frame into connected regions, and let every coastline segment
// vote: the cell just to its right is water, the cell just to its left is land.
// A region is sea when its water votes win. Voting (rather than flood-filling
// from water seeds) survives narrow docks and jetties, where a seed can land on
// the far bank.
const SEA = 1;
const BARRIER = 2;
const sea = new Uint8Array(G.size);
const coast = F.coast ? layer("coastline").filter((e): e is OsmWay => e.type === "way") : [];
for (const way of coast) {
  const pts = toWorld(way.geometry ?? []);
  for (let k = 1; k < pts.length; k++) G.line(pts[k - 1], pts[k], (i) => (sea[i] = BARRIER));
}
{
  const region = new Int32Array(G.size).fill(-1);
  const queue = new Int32Array(G.size);
  let regions = 0;
  for (let start = 0; start < G.size; start++) {
    if (region[start] >= 0 || sea[start] === BARRIER) continue;
    let head = 0;
    let tail = 0;
    region[start] = regions;
    queue[tail++] = start;
    while (head < tail) {
      const i = queue[head++];
      const x = i % G.w;
      const n0 = x > 0 ? i - 1 : -1;
      const n1 = x < G.w - 1 ? i + 1 : -1;
      for (const j of [n0, n1, i - G.w, i + G.w]) {
        if (j < 0 || j >= G.size || region[j] >= 0 || sea[j] === BARRIER) continue;
        region[j] = regions;
        queue[tail++] = j;
      }
    }
    regions++;
  }
  const water = new Float64Array(regions);
  const land = new Float64Array(regions);
  for (const way of coast) {
    const pts = toWorld(way.geometry ?? []);
    for (let k = 1; k < pts.length; k++) {
      const [ax, az] = pts[k - 1];
      const [bx, bz] = pts[k];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      // Right of travel on a north-up map is (dy, −dx); with z = −north that is (−dz, dx) in world (x, z).
      const rx = -(bz - az) / len;
      const rz = (bx - ax) / len;
      const steps = Math.max(1, Math.round(len / CELL));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const mx = ax + (bx - ax) * t;
        const mz = az + (bz - az) * t;
        for (const off of [1.2, 2]) {
          const wi = G.index(mx + rx * CELL * off, mz + rz * CELL * off);
          if (wi >= 0 && region[wi] >= 0) water[region[wi]] += 1 / off;
          const li = G.index(mx - rx * CELL * off, mz - rz * CELL * off);
          if (li >= 0 && region[li] >= 0) land[region[li]] += 1 / off;
        }
      }
    }
  }
  for (let i = 0; i < G.size; i++) {
    const r = region[i];
    sea[i] = r >= 0 && water[r] > land[r] ? SEA : 0;
  }
  // Barrier cells take the majority of their neighbours.
  for (let i = 0; i < G.size; i++) {
    if (region[i] >= 0) continue;
    const x = i % G.w;
    let w = 0;
    let n = 0;
    for (const j of [x > 0 ? i - 1 : -1, x < G.w - 1 ? i + 1 : -1, i - G.w, i + G.w]) {
      if (j < 0 || j >= G.size || region[j] < 0) continue;
      n++;
      w += sea[j];
    }
    sea[i] = n > 0 && w * 2 > n ? SEA : 0;
  }
}
const isSea = (i: number) => sea[i] === SEA;
{
  let n = 0;
  for (let i = 0; i < G.size; i++) n += sea[i];
  log(`coastline: ${coast.length} ways, sea ${((n / G.size) * 100).toFixed(1)} % of the frame`);
}

// Signed distance to the shore, in world units (+ on land).
const distToSea = distanceField(G.w, G.h, (i) => isSea(i));
const distToLand = distanceField(G.w, G.h, (i) => !isSea(i));
const SHORE_SCALE = 60; // world units: encoding saturates about 3 × this from the shore
const shore = new Uint8Array(G.size);
for (let i = 0; i < G.size; i++) {
  const d = isSea(i) ? -(distToLand[i] - 0.5) * CELL : (distToSea[i] - 0.5) * CELL;
  const e = Math.sign(d) * (1 - Math.exp(-Math.abs(d) / SHORE_SCALE));
  shore[i] = Math.max(0, Math.min(255, Math.round(128 + e * 127)));
}
log(`shore field: ${(write("shore.png", encodePng(G.w, G.h, 1, shore)) / 1e6).toFixed(2)} MB`);

// ─── 2. Terrain (AWS Terrain Tiles, terrarium encoding) ──────────────────────
const TZ = 12;
const tileOf = (lat: number, lon: number) => {
  const n = 2 ** TZ;
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
};
const ta = tileOf(GB.maxLat, GB.minLon);
const tb = tileOf(GB.minLat, GB.maxLon);
const tx0 = Math.floor(ta.x);
const ty0 = Math.floor(ta.y);
const mosaicW = (Math.floor(tb.x) - tx0 + 1) * 256;
const mosaicH = (Math.floor(tb.y) - ty0 + 1) * 256;
const dem = new Float32Array(mosaicW * mosaicH);
for (let tx = tx0; tx <= Math.floor(tb.x); tx++) {
  for (let ty = ty0; ty <= Math.floor(tb.y); ty++) {
    const file = join(CACHE, "terrain", `${TZ}_${tx}_${ty}.png`);
    if (!existsSync(file)) throw new Error(`missing terrain tile ${file}: run fetch-sources.ts elevation`);
    const png = decodePng(readFileSync(file));
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const s = (y * 256 + x) * png.channels;
        const v = png.data[s] * 256 + png.data[s + 1] + png.data[s + 2] / 256 - 32768;
        dem[((ty - ty0) * 256 + y) * mosaicW + (tx - tx0) * 256 + x] = v;
      }
    }
  }
}
const demAt = (lat: number, lon: number) => {
  const t = tileOf(lat, lon);
  const fx = Math.min(mosaicW - 1.001, Math.max(0, (t.x - tx0) * 256 - 0.5));
  const fy = Math.min(mosaicH - 1.001, Math.max(0, (t.y - ty0) * 256 - 0.5));
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const ax = fx - ix;
  const ay = fy - iy;
  const i = iy * mosaicW + ix;
  return (dem[i] * (1 - ax) + dem[i + 1] * ax) * (1 - ay) + (dem[i + mosaicW] * (1 - ax) + dem[i + mosaicW + 1] * ax) * ay;
};

const TCELL = 10;
const tCols = Math.ceil(W.width / TCELL) + 1;
const tRows = Math.ceil(W.depth / TCELL) + 1;
let heights = new Float32Array(tCols * tRows);
const tLand = new Uint8Array(tCols * tRows);
for (let r = 0; r < tRows; r++) {
  for (let c = 0; c < tCols; c++) {
    const x = W.minX + c * TCELL;
    const z = W.minZ + r * TCELL;
    const g = toGeo(x, z);
    const i = r * tCols + c;
    const gi = G.index(Math.min(W.maxX - 0.01, x), Math.min(W.maxZ - 0.01, z));
    tLand[i] = gi >= 0 && !isSea(gi) ? 1 : 0;
    heights[i] = demAt(g.lat, g.lon);
  }
}
// Remove building / tree spikes from the surface model (morphological opening, r = 2 cells ≈ 200 m), then soften.
const morph = (src: Float32Array, r: number, op: "min" | "max") => {
  const out = new Float32Array(src.length);
  const tmp = new Float32Array(src.length);
  const f = op === "min" ? Math.min : Math.max;
  for (let y = 0; y < tRows; y++)
    for (let x = 0; x < tCols; x++) {
      let v = src[y * tCols + x];
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < tCols) v = f(v, src[y * tCols + xx]);
      }
      tmp[y * tCols + x] = v;
    }
  for (let y = 0; y < tRows; y++)
    for (let x = 0; x < tCols; x++) {
      let v = tmp[y * tCols + x];
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < tRows) v = f(v, tmp[yy * tCols + x]);
      }
      out[y * tCols + x] = v;
    }
  return out;
};
heights = morph(morph(heights, 2, "min"), 2, "max");
{
  const blurred = new Float32Array(heights.length);
  for (let y = 0; y < tRows; y++)
    for (let x = 0; x < tCols; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= tCols || yy >= tRows) continue;
          s += heights[yy * tCols + xx];
          n++;
        }
      blurred[y * tCols + x] = s / n;
    }
  heights = blurred;
}
// Inland cities: heights above the area's lowest point (the sea level does not appear).
let terrainBaseM = 0;
if (CITY.terrainBase === "lowest-point") {
  terrainBaseM = Infinity;
  for (const h of heights) terrainBaseM = Math.min(terrainBaseM, h);
  for (let i = 0; i < heights.length; i++) heights[i] -= terrainBaseM;
  log(`terrain rebased to the lowest point, ${terrainBaseM.toFixed(1)} m above sea level`);
}
// Land never sits below the sea surface; sea cells sit just below it.
for (let i = 0; i < heights.length; i++) heights[i] = tLand[i] ? Math.max(1.2, heights[i]) : Math.min(-1, Math.max(-6, heights[i]));
const terrain: TerrainGrid = { cols: tCols, rows: tRows, x0: W.minX, z0: W.minZ, cell: TCELL, heights: new Int16Array(heights.length) };
const syncTerrain = () => {
  for (let i = 0; i < heights.length; i++) terrain.heights[i] = Math.round(Math.max(-3000, Math.min(30000, heights[i] * 10)));
};
syncTerrain();
const ground = (x: number, z: number) => terrainHeight(terrain, x, z);

// ─── 3. Water bodies (lakes are drawn at their own level) ────────────────────
interface Lake {
  name: string;
  level: number;
  outers: V2[][];
  inners: V2[][];
  area: number;
}
const lakes: Lake[] = [];
const waterEls = layer("water");
for (const e of waterEls) {
  const t = e.tags ?? {};
  if (t.water === "river" || t.waterway === "riverbank" || t.water === "canal") continue;
  const { outers, inners } = areaRings(e);
  if (!outers.length) continue;
  const area = outers.reduce((a, r) => a + Math.abs(signedArea(r)), 0) * METRES_PER_UNIT ** 2;
  if (area < 4000) continue;
  // A water polygon that is mostly sea (harbour basins, docks) is already sea.
  const c = centroid(outers[0]);
  const ci = G.index(c[0], c[1]);
  if (ci >= 0 && isSea(ci)) continue;
  lakes.push({ name: t.name ?? t["name:en"] ?? "", level: 0, outers, inners, area });
}
// Lake level: low percentile of the surface model inside; flatten terrain under each lake to just below it.
const tGrid = new Grid(tCols, tRows, W.minX - TCELL / 2, W.minZ - TCELL / 2, TCELL);
for (const lake of lakes) {
  const cells: number[] = [];
  tGrid.fill([...lake.outers, ...lake.inners], (i) => cells.push(i));
  if (cells.length === 0) {
    const c = centroid(lake.outers[0]);
    lake.level = ground(c[0], c[1]) + 0.04;
    continue;
  }
  const hs = cells.map((i) => heights[i]).sort((a, b) => a - b);
  const levelM = Math.max(0.5, hs[Math.floor(hs.length * 0.2)]);
  for (const i of cells) heights[i] = Math.min(heights[i], levelM - 0.8);
  lake.level = (levelM / METRES_PER_UNIT) * TERRAIN_EXAGGERATION + 0.03;
}
syncTerrain();
write(
  "terrain.bin",
  packGeoBin({ cols: tCols, rows: tRows, x0: W.minX, z0: W.minZ, cell: TCELL, exaggeration: TERRAIN_EXAGGERATION, source: "AWS Terrain Tiles (SRTM composite), smoothed" }, { heights: terrain.heights }),
);
{
  let max = 0;
  for (const h of heights) max = Math.max(max, h);
  log(`terrain ${tCols}×${tRows} @ ${TCELL * METRES_PER_UNIT} m, max ${max.toFixed(0)} m; ${lakes.length} lakes`);
}
{
  const pos = new Buf(Float32Array);
  const idx = new Buf(Uint32Array);
  const meta: { name: string; level: number; area: number; centre: V2 }[] = [];
  let verts = 0;
  for (const lake of lakes) {
    for (const outer of lake.outers) {
      const o = simplifyRing(outer, 0.4);
      if (o.length < 3) continue;
      const holes = lake.inners.filter((h) => pointInRing(h[0][0], h[0][1], outer)).map((h) => simplifyRing(h, 0.4)).filter((h) => h.length >= 3);
      let tris: number[][];
      try {
        tris = ShapeUtils.triangulateShape(o.map((p) => new Vector2(...p)), holes.map((h) => h.map((p) => new Vector2(...p))));
      } catch {
        continue;
      }
      const all = [o, ...holes].flat();
      for (const p of all) pos.push(p[0], lake.level, p[1]);
      for (const [a, b, c] of tris) {
        const cross = (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[b][1] - all[a][1]) * (all[c][0] - all[a][0]);
        if (cross < 0) idx.push(verts + a, verts + b, verts + c);
        else idx.push(verts + a, verts + c, verts + b);
      }
      verts += all.length;
    }
    if (lake.area > 200_000) meta.push({ name: lake.name, level: lake.level, area: Math.round(lake.area), centre: centroid(lake.outers[0]) });
  }
  write("lakes.bin", packGeoBin({ lakes: meta }, { pos: pos.out(), idx: indices(idx.out()) }));
}

// ─── 4. Land-cover colours ───────────────────────────────────────────────────
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const COLORS = {
  land: hex("#e7dfd1"),
  commercial: hex("#e4d9cb"),
  industrial: hex("#d3cdc4"),
  railway: hex("#d0c4b3"),
  construction: hex("#dccdb4"),
  landfill: hex("#bdb093"),
  military: hex("#cfd2bd"),
  aerodrome: hex("#dcd8cd"),
  apron: hex("#c6c3bc"),
  taxiway: hex("#b4b1ab"),
  runway: hex("#8d8a86"),
  scrub: hex("#c2cb9c"),
  park: hex("#b4c78c"),
  forest: hex("#8eaa6c"),
  reserve: hex("#9db37a"),
  wetland: hex("#7f9b70"),
  beach: hex("#eee0bd"),
  water: hex("#8dbcc4"),
  building: hex("#cfc5b6"),
  minor: hex("#f4efe6"),
  major: hex("#a7a198"),
  rail: hex("#9a9083"),
  sea: hex("#9fc6cb"),
};
// Quieter cities: land-cover colours mixed toward their own grey.
if (CITY.groundSaturation < 1) {
  for (const c of Object.values(COLORS)) {
    const grey = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    for (let k = 0; k < 3; k++) c[k] = Math.round(grey + (c[k] - grey) * CITY.groundSaturation);
  }
}
// Class codes for later sampling (trees, rooftop props).
const C = { land: 1, commercial: 2, industrial: 3, railway: 4, construction: 5, aerodrome: 6, apron: 7, runway: 8, park: 9, forest: 10, wetland: 11, beach: 12, water: 13, building: 14, road: 15, scrub: 16, reserve: 17 } as const;
const cls = new Uint8Array(G.size);
const rgb = new Uint8Array(G.size * 3);
for (let i = 0; i < G.size; i++) {
  const c = isSea(i) ? COLORS.sea : COLORS.land;
  rgb[i * 3] = c[0];
  rgb[i * 3 + 1] = c[1];
  rgb[i * 3 + 2] = c[2];
  cls[i] = isSea(i) ? 0 : C.land;
}
const paintFn = (color: [number, number, number], code: number, alpha = 1) => (i: number) => {
  if (isSea(i)) return;
  if (alpha >= 1) {
    rgb[i * 3] = color[0];
    rgb[i * 3 + 1] = color[1];
    rgb[i * 3 + 2] = color[2];
  } else {
    rgb[i * 3] = Math.round(rgb[i * 3] * (1 - alpha) + color[0] * alpha);
    rgb[i * 3 + 1] = Math.round(rgb[i * 3 + 1] * (1 - alpha) + color[1] * alpha);
    rgb[i * 3 + 2] = Math.round(rgb[i * 3 + 2] * (1 - alpha) + color[2] * alpha);
  }
  if (code) cls[i] = code;
};
const paintArea = (e: OsmElement, color: [number, number, number], code: number, alpha = 1) => {
  const { outers, inners } = areaRings(e);
  if (outers.length) G.fill([...outers, ...inners], paintFn(color, code, alpha));
};
const landuseEls = layer("landuse");
const greenEls = layer("green");
const tag = (e: OsmElement, k: string) => e.tags?.[k];
for (const e of landuseEls) {
  const lu = tag(e, "landuse");
  if (lu === "commercial" || lu === "retail") paintArea(e, COLORS.commercial, C.commercial);
  else if (lu === "industrial" || lu === "port") paintArea(e, COLORS.industrial, C.industrial);
  else if (lu === "railway") paintArea(e, COLORS.railway, C.railway);
  else if (lu === "military") paintArea(e, COLORS.military, C.land);
}
for (const e of landuseEls) {
  const lu = tag(e, "landuse");
  if (lu === "construction" || lu === "brownfield") paintArea(e, COLORS.construction, C.construction);
  else if (lu === "landfill") paintArea(e, COLORS.landfill, C.construction);
}
for (const e of landuseEls) if (tag(e, "aeroway") === "aerodrome") paintArea(e, COLORS.aerodrome, C.aerodrome);
for (const e of greenEls) if (tag(e, "boundary") === "national_park" || tag(e, "boundary") === "protected_area" || tag(e, "leisure") === "nature_reserve") paintArea(e, COLORS.reserve, C.reserve);
for (const e of greenEls) if (/^(scrub|grassland|heath)$/.test(tag(e, "natural") ?? "") || /^(meadow|farmland|orchard|village_green)$/.test(tag(e, "landuse") ?? "")) paintArea(e, COLORS.scrub, C.scrub);
for (const e of greenEls) if (/^(park|garden|golf_course|pitch|playground|stadium)$/.test(tag(e, "leisure") ?? "") || /^(grass|recreation_ground|cemetery)$/.test(tag(e, "landuse") ?? "")) paintArea(e, COLORS.park, C.park);
for (const e of greenEls) if (tag(e, "landuse") === "forest" || tag(e, "natural") === "wood") paintArea(e, COLORS.forest, C.forest);
for (const e of greenEls) if (tag(e, "natural") === "wetland") paintArea(e, COLORS.wetland, C.wetland);
for (const e of greenEls) if (/^(beach|sand)$/.test(tag(e, "natural") ?? "")) paintArea(e, COLORS.beach, C.beach);
for (const e of landuseEls) {
  const a = tag(e, "aeroway");
  if (a === "apron") paintArea(e, COLORS.apron, C.apron);
}
const runways: { ref: string; pts: V2[]; width: number }[] = [];
for (const e of landuseEls) {
  const a = tag(e, "aeroway");
  if (e.type !== "way" || (a !== "taxiway" && a !== "runway")) continue;
  const pts = toWorld(e.geometry ?? []);
  const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.01;
  if (closed) paintArea(e, a === "runway" ? COLORS.runway : COLORS.taxiway, a === "runway" ? C.runway : C.apron);
  else {
    const width = (parseMetres(e.tags?.width) ?? (a === "runway" ? 45 : 23)) / METRES_PER_UNIT;
    G.stroke(pts, width, paintFn(a === "runway" ? COLORS.runway : COLORS.taxiway, a === "runway" ? C.runway : C.apron));
    if (a === "runway") runways.push({ ref: e.tags?.ref ?? "", pts, width });
  }
}
for (const lake of lakes) G.fill([...lake.outers, ...lake.inners], paintFn(COLORS.water, C.water));
for (const e of waterEls) {
  const t = e.tags ?? {};
  if (t.water === "river" || t.waterway === "riverbank" || t.water === "canal" || t.water === "pond" || t.water === "basin") paintArea(e, COLORS.water, C.water);
}
const rivers = lineLayer("rivers").filter((e): e is OsmWay => e.type === "way");
for (const r of rivers) {
  const w = r.tags?.waterway === "river" ? 2.6 : r.tags?.waterway === "canal" ? 1.6 : 0.9;
  G.stroke(toWorld(r.geometry ?? []), w, paintFn(COLORS.water, C.water));
}
log(`land cover painted (${landuseEls.length} land-use, ${greenEls.length} green, ${waterEls.length} water, ${rivers.length} rivers)`);

// ─── 5. Roads and rail ───────────────────────────────────────────────────────
type RoadClass = "motorway" | "trunk" | "primary" | "secondary" | "tertiary" | "link" | "minor";
const ROAD: Record<RoadClass, { width: number; code: number; lift: number }> = {
  motorway: { width: 2.3, code: 0, lift: 0.1 },
  trunk: { width: 2.0, code: 1, lift: 0.095 },
  primary: { width: 1.6, code: 2, lift: 0.09 },
  secondary: { width: 1.25, code: 3, lift: 0.085 },
  tertiary: { width: 0.95, code: 4, lift: 0.08 },
  link: { width: 0.85, code: 5, lift: 0.078 },
  minor: { width: 0.55, code: 6, lift: 0.06 },
};
const roadClass = (h: string | undefined): RoadClass =>
  h === "motorway" ? "motorway" : h === "trunk" ? "trunk" : h === "primary" ? "primary" : h === "secondary" ? "secondary" : h === "tertiary" ? "tertiary" : h?.endsWith("_link") ? "link" : "minor";

const isBridge = (t: Record<string, string> | undefined) => !!t && (t.bridge === "yes" || t.bridge === "viaduct" || t.bridge === "cantilever" || t.bridge === "movable" || t.man_made === "bridge");
const isTunnel = (t: Record<string, string> | undefined) => !!t && (t.tunnel === "yes" || t.tunnel === "building_passage" || t.covered === "yes" || Number(t.layer) < 0);
/** Deck height above ground for a bridge, with ramps at both ends. */
const deckProfile = (t: Record<string, string>, s: number, len: number) => {
  const layerN = Math.max(1, Math.min(3, Number(t.layer) || 1));
  const deck = 0.55 + layerN * 0.45;
  const ramp = Math.min(len / 2.5, 22);
  if (ramp <= 0.5) return deck * 0.4;
  const e = (v: number) => {
    const k = Math.max(0, Math.min(1, v / ramp));
    return k * k * (3 - 2 * k);
  };
  return deck * Math.min(e(s), e(len - s));
};

const roadEls = lineLayer("roads").filter((e): e is OsmWay => e.type === "way");
const majorRoads = new RibbonMesh();
const piers = new Buf(Float32Array);
const lights = new Buf(Float32Array);
const roadLabels: { name: string; cls: RoadClass; at: V2; angle: number; length: number }[] = [];
const necklace: V2[][] = [];
const seaLink: V2[][] = [];
const trafficLanes: { cls: RoadClass; oneway: boolean; pts: number[]; bridge: boolean; name: string }[] = [];
const namedLength = new Map<string, { len: number; best: { at: V2; angle: number; cls: RoadClass; length: number } }>();
for (const way of roadEls) {
  const t = way.tags ?? {};
  if (isTunnel(t)) continue;
  const cls = roadClass(t.highway);
  const spec = ROAD[cls];
  const pts = simplifyLine(toWorld(way.geometry ?? []), 0.08);
  if (pts.length < 2) continue;
  const bridge = isBridge(t);
  const total = lineLength(pts);
  const yAt = (x: number, z: number, s: number, len: number) => {
    const g = ground(x, z);
    return bridge ? Math.max(g, 0) + spec.lift + deckProfile(t, s, len) : g + spec.lift;
  };
  majorRoads.add(pts, { width: spec.width, y: yAt, tag: spec.code + (bridge ? 16 : 0), maxSegment: bridge ? 3 : 8 });
  G.stroke(pts, spec.width, paintFn(COLORS.major, C.road));
  // Bridge piers every ~35 m where the deck is clear of the ground.
  if (bridge && total > 3) {
    let s = 0;
    let seg = 0;
    let segStart = 0;
    for (let d = 2; d < total - 2; d += 3.5) {
      while (seg < pts.length - 2 && segStart + Math.hypot(pts[seg + 1][0] - pts[seg][0], pts[seg + 1][1] - pts[seg][1]) < d) {
        segStart += Math.hypot(pts[seg + 1][0] - pts[seg][0], pts[seg + 1][1] - pts[seg][1]);
        seg++;
      }
      const a = pts[seg];
      const b = pts[seg + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const k = (d - segStart) / L;
      const x = a[0] + (b[0] - a[0]) * k;
      const z = a[1] + (b[1] - a[1]) * k;
      const top = yAt(x, z, d, total) - 0.12;
      const bottom = Math.min(ground(x, z), -0.2);
      if (top - Math.max(bottom, ground(x, z)) > 0.35) piers.push(x, z, top, bottom, spec.width * 0.42, Math.atan2(b[0] - a[0], b[1] - a[1]));
      s = d;
    }
    void s;
  }
  // Street lights along fast roads (lit at night); the Queen's Necklace and Sea Link get their own.
  const name = t.name ?? "";
  if (F.specialLighting?.necklace.test(name)) necklace.push(pts);
  if (F.specialLighting?.seaLink.test(name)) seaLink.push(pts);
  if (cls === "motorway" || cls === "trunk" || cls === "primary") {
    const every = cls === "primary" ? 6 : 5;
    let acc = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = every - acc; d < L; d += every) {
        const x = a[0] + ((b[0] - a[0]) * d) / L;
        const z = a[1] + ((b[1] - a[1]) * d) / L;
        lights.push(x, yAt(x, z, 0, total) + 0.02, z, cls === "primary" ? 0 : 1);
      }
      acc = (acc + L) % every;
    }
  }
  if (name && (cls === "motorway" || cls === "trunk" || cls === "primary")) {
    const mid = pts[Math.floor(pts.length / 2)];
    const nxt = pts[Math.min(pts.length - 1, Math.floor(pts.length / 2) + 1)];
    const prev = namedLength.get(name);
    const entry = { len: (prev?.len ?? 0) + total, best: prev && prev.best.length > total ? prev.best : { at: mid, angle: Math.atan2(nxt[1] - mid[1], nxt[0] - mid[0]), cls, length: total } };
    namedLength.set(name, entry);
  }
  if (cls !== "minor" && F.transitRoutes) {
    const flat: number[] = [];
    let acc = 0;
    for (let k = 0; k < pts.length; k++) {
      if (k > 0) acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      flat.push(round(pts[k][0]), round(yAt(pts[k][0], pts[k][1], acc, total)), round(pts[k][1]));
    }
    trafficLanes.push({ cls, oneway: t.oneway === "yes" || cls === "motorway" || t.junction === "roundabout", pts: flat, bridge, name });
  }
}
for (const [name, v] of namedLength) if (v.len > 60) roadLabels.push({ name, cls: v.best.cls, at: v.best.at, angle: v.best.angle, length: Math.round(v.len) });
// Queen's Necklace: dense lamps along Marine Drive.
const necklaceLamps = new Buf(Float32Array);
for (const pts of necklace) {
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 2 - acc; d < L; d += 2) {
      const x = a[0] + ((b[0] - a[0]) * d) / L;
      const z = a[1] + ((b[1] - a[1]) * d) / L;
      necklaceLamps.push(x, ground(x, z) + 0.1, z, 2);
    }
    acc = (acc + L) % 2;
  }
}
write(
  "roads.bin",
  packGeoBin(
    { classes: Object.fromEntries(Object.entries(ROAD).map(([k, v]) => [k, v.code])), labels: roadLabels.sort((a, b) => b.length - a.length).slice(0, 80) },
    { pos: majorRoads.pos.out(), uv: majorRoads.uv.out(), tag: majorRoads.tag.out(), idx: indices(majorRoads.idx.out()), piers: piers.out(), lights: lights.out(), necklace: necklaceLamps.out() },
  ),
);
log(`roads: ${roadEls.length} major ways → ${majorRoads.verts} verts, ${piers.count / 6} piers, ${lights.count / 4 + necklaceLamps.count / 4} lights`);

// Rail and metro.
const railEls = lineLayer("rail").filter((e): e is OsmWay => e.type === "way");
const railMesh = new RibbonMesh();
const railPiers = new Buf(Float32Array);
type RailKind = "suburban" | "metro" | "monorail";
let undergroundWays = 0;
const railGraph: { kind: RailKind; pts: [number, number, number][] }[] = [];
for (const way of railEls) {
  const t = way.tags ?? {};
  const kind: RailKind = t.railway === "monorail" ? "monorail" : t.railway === "subway" || t.railway === "light_rail" ? "metro" : "suburban";
  const service = t.service;
  if (kind === "suburban" && service && service !== "spur") continue;
  if (kind === "metro" && service && service !== "crossover") continue;
  // Underground metro is drawn at street level in its own style, where the city asks for it.
  const underground = isTunnel(t);
  if (underground && !(F.undergroundMetro && kind === "metro")) continue;
  const pts = simplifyLine(toWorld(way.geometry ?? []), 0.05);
  if (pts.length < 2) continue;
  const elevated = !underground && (kind !== "suburban" ? isBridge(t) || Number(t.layer) > 0 || kind === "monorail" : isBridge(t));
  const deck = kind === "monorail" ? 1.3 : kind === "metro" ? 1.45 : 0.7;
  const yAt = (x: number, z: number, s: number, len: number) => {
    const g = Math.max(ground(x, z), 0);
    if (!elevated) return g + 0.07;
    const ramp = kind === "suburban" ? Math.min(len / 2.5, 12) : 0;
    const e = (v: number) => (ramp <= 0 ? 1 : Math.min(1, Math.max(0, v / ramp)));
    return g + 0.07 + deck * Math.min(e(s), e(len - s));
  };
  // Underground lines are a schematic band (8 m), wide enough to follow from the overview.
  railMesh.add(pts, { width: underground ? 0.8 : kind === "monorail" ? 0.25 : 0.32, y: yAt, tag: (kind === "suburban" ? 0 : kind === "metro" ? 1 : 2) + (elevated ? 8 : 0) + (underground ? 16 : 0), maxSegment: 4 });
  if (underground) {
    undergroundWays++;
    continue;
  }
  if (!elevated) G.stroke(pts, 0.45, paintFn(COLORS.rail, C.road));
  if (elevated && kind !== "suburban") {
    let acc = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 3 - acc; d < L; d += 3) {
        const x = a[0] + ((b[0] - a[0]) * d) / L;
        const z = a[1] + ((b[1] - a[1]) * d) / L;
        railPiers.push(x, z, yAt(x, z, 99, 999) - 0.1, ground(x, z), kind === "monorail" ? 0.22 : 0.3, Math.atan2(b[0] - a[0], b[1] - a[1]));
      }
      acc = (acc + L) % 3;
    }
  }
  // The route graph uses the unsimplified geometry: junctions sit on shared OSM nodes that simplification can drop.
  const raw = toWorld(way.geometry ?? []);
  const rawTotal = lineLength(raw);
  let acc = 0;
  railGraph.push({
    kind,
    pts: raw.map((p, k) => {
      if (k > 0) acc += Math.hypot(p[0] - raw[k - 1][0], p[1] - raw[k - 1][1]);
      return [p[0], yAt(p[0], p[1], acc, rawTotal), p[1]];
    }),
  });
}
write("rail.bin", packGeoBin({ kinds: { suburban: 0, metro: 1, monorail: 2 }, elevated: 8, underground: 16 }, { pos: railMesh.pos.out(), uv: railMesh.uv.out(), tag: railMesh.tag.out(), idx: indices(railMesh.idx.out()), piers: railPiers.out() }));
log(`rail: ${railGraph.length} track ways, ${undergroundWays} underground metro ways at street level, ${railPiers.count / 6} viaduct piers`);

// ─── 6. Transit routes for the animated trains (illustrative, not tracking) ──
const stationEls = layer("stations").filter((e): e is OsmNode => e.type === "node" && !!e.tags?.name);
interface Station {
  name: string;
  kind: RailKind;
  at: V2;
}
const stations: Station[] = [];
const stationName = (t: Record<string, string>) => (t["name:en"] ?? t.name ?? "").trim().replace(/\s+/g, " ");
for (const s of stationEls) {
  const t = s.tags ?? {};
  if (t.railway !== "station" && t.railway !== "halt") continue; // bare public_transport=station is often a bus station
  const kind: RailKind = t.monorail === "yes" || t.station === "monorail" ? "monorail" : t.subway === "yes" || t.station === "subway" || t.light_rail === "yes" || /metro/i.test(t.network ?? "") ? "metro" : "suburban";
  const at = project(s.lat, s.lon);
  const name = stationName(t);
  if (stations.some((o) => o.name === name && o.kind === kind && Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < 30)) continue;
  stations.push({ name, kind, at });
}
/** Route termini by exact name among every station-like node (some, like Vashi, carry no railway tag). */
const terminus = (name: string): V2 | null => {
  const hit = stationEls.find((s) => stationName(s.tags ?? {}).toLowerCase() === name.toLowerCase() && s.tags?.station !== "subway" && s.tags?.station !== "monorail");
  return hit ? project(hit.lat, hit.lon) : null;
};

const keyOf = (p: [number, number, number]) => `${Math.round(p[0] * 20)},${Math.round(p[2] * 20)}`;
function buildGraph(kinds: RailKind[]) {
  const nodes = new Map<string, [number, number, number]>();
  const adj = new Map<string, { to: string; w: number }[]>();
  for (const g of railGraph) {
    if (!kinds.includes(g.kind)) continue;
    for (let k = 1; k < g.pts.length; k++) {
      const a = keyOf(g.pts[k - 1]);
      const b = keyOf(g.pts[k]);
      nodes.set(a, g.pts[k - 1]);
      nodes.set(b, g.pts[k]);
      const w = Math.hypot(g.pts[k][0] - g.pts[k - 1][0], g.pts[k][2] - g.pts[k - 1][2]);
      (adj.get(a) ?? adj.set(a, []).get(a)!).push({ to: b, w });
      (adj.get(b) ?? adj.set(b, []).get(b)!).push({ to: a, w });
    }
  }
  return { nodes, adj };
}
function nearestNode(graph: ReturnType<typeof buildGraph>, at: V2) {
  let best = "";
  let bd = Infinity;
  for (const [k, p] of graph.nodes) {
    const d = Math.hypot(p[0] - at[0], p[2] - at[1]);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return { key: best, d: bd };
}
function shortestPath(graph: ReturnType<typeof buildGraph>, from: string, to: string): [number, number, number][] | null {
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  // Binary-heap Dijkstra.
  const heap: [number, string][] = [[0, from]];
  const pushH = (item: [number, string]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const popH = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, k] = popH();
    if (k === to) break;
    if (d > (dist.get(k) ?? Infinity)) continue;
    for (const e of graph.adj.get(k) ?? []) {
      const nd = d + e.w;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, k);
        pushH([nd, e.to]);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path: [number, number, number][] = [];
  for (let k: string | undefined = to; k; k = prev.get(k)) path.push(graph.nodes.get(k)!);
  return path.reverse();
}
const stopsAlong = (path: [number, number, number][], kind: RailKind) => {
  const s: number[] = [0];
  for (let i = 1; i < path.length; i++) s.push(s[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const stops: { name: string; s: number }[] = [];
  for (const st of stations) {
    if (st.kind !== kind) continue;
    let best = Infinity;
    let bs = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((st.at[0] - a[0]) * dx + (st.at[1] - a[2]) * dz) / l2));
      const d = Math.hypot(st.at[0] - (a[0] + dx * t), st.at[1] - (a[2] + dz * t));
      if (d < best) {
        best = d;
        bs = s[i - 1] + Math.sqrt(l2) * t;
      }
    }
    if (best < 9 && !stops.some((x) => Math.abs(x.s - bs) < 8)) stops.push({ name: st.name, s: round(bs, 1) });
  }
  return { length: s[s.length - 1], stops: stops.sort((a, b) => a.s - b.s) };
};
const transitRoutes: { id: string; name: string; line: string; kind: RailKind; color: string; path: number[]; length: number; stops: { name: string; s: number }[] }[] = [];
if (F.transitRoutes) {
  const suburban = buildGraph(["suburban"]);
  for (const r of F.transitRoutes.suburban) {
    const a = terminus(r.from);
    const b = terminus(r.to);
    if (!a || !b) {
      console.warn(`  route ${r.id}: station not found (${!a ? r.from : r.to})`);
      continue;
    }
    const path = shortestPath(suburban, nearestNode(suburban, a).key, nearestNode(suburban, b).key);
    if (!path) {
      console.warn(`  route ${r.id}: no rail path`);
      continue;
    }
    const simple = simplifyLine(path.map((p) => [p[0], p[2]] as V2), 0.05);
    const path3 = simple.map((p) => [p[0], path.find((q) => q[0] === p[0] && q[2] === p[1])?.[1] ?? ground(p[0], p[1]) + 0.07, p[1]] as [number, number, number]);
    const { length, stops } = stopsAlong(path3, "suburban");
    transitRoutes.push({ ...r, path: path3.flat().map((v) => round(v)), length: round(length, 1), stops });
  }
  // Metro and monorail: each connected line's longest path (graph diameter), so no names are needed.
  for (const kind of ["metro", "monorail"] as const) {
    const g = buildGraph([kind]);
    const seen = new Set<string>();
    let n = 0;
    for (const startKey of g.nodes.keys()) {
      if (seen.has(startKey)) continue;
      const comp: string[] = [];
      const stack = [startKey];
      seen.add(startKey);
      while (stack.length) {
        const k = stack.pop()!;
        comp.push(k);
        for (const e of g.adj.get(k) ?? []) {
          if (seen.has(e.to)) continue;
          seen.add(e.to);
          stack.push(e.to);
        }
      }
      const far = (from: string) => {
        // One label-correcting sweep from `from` to every node of the line.
        const dist = new Map<string, number>([[from, 0]]);
        const queue = [from];
        while (queue.length) {
          const k = queue.shift()!;
          for (const e of g.adj.get(k) ?? []) {
            const nd = dist.get(k)! + e.w;
            if (nd < (dist.get(e.to) ?? Infinity)) {
              dist.set(e.to, nd);
              queue.push(e.to);
            }
          }
        }
        let best = from;
        for (const [k, d] of dist) if (d > (dist.get(best) ?? 0)) best = k;
        return { key: best, d: dist.get(best) ?? 0 };
      };
      const a = far(comp[0]);
      const b = far(a.key);
      if (b.d < 250) continue; // depot sidings and short connectors, not lines
      const path = shortestPath(g, a.key, b.key);
      if (!path) continue;
      const simple = simplifyLine(path.map((p) => [p[0], p[2]] as V2), 0.05);
      const path3 = simple.map((p) => [p[0], path.find((q) => q[0] === p[0] && q[2] === p[1])?.[1] ?? 1.5, p[1]] as [number, number, number]);
      const { length, stops } = stopsAlong(path3, kind);
      n++;
      transitRoutes.push({
        id: `${kind}-${n}`,
        name: kind === "monorail" ? "Mumbai Monorail" : `Metro line`,
        line: stops.length >= 2 ? `${stops[0].name} – ${stops[stops.length - 1].name}` : "Metro",
        kind,
        color: kind === "monorail" ? "#8e5bc9" : ["#2c8fd6", "#e5a01f", "#d24e9a", "#24a37a", "#7a5ac7"][n % 5],
        path: path3.flat().map((v) => round(v)),
        length: round(length, 1),
        stops,
      });
    }
  }
}
write("transit.json", json({ routes: transitRoutes, stations: stations.map((s) => ({ name: s.name, kind: s.kind, at: s.at })), lanes: trafficLanes }));
log(`transit: ${transitRoutes.map((r) => `${r.id} ${(r.length / 100).toFixed(1)} km/${r.stops.length} stops`).join(", ")}; ${trafficLanes.length} traffic lanes`);

// ─── 7. Buildings ────────────────────────────────────────────────────────────
const TILE = CITY.tileUnits;
const tileCols = Math.ceil(W.width / TILE);
const tileRows = Math.ceil(W.depth / TILE);
const tileOrigin = (c: number, r: number): V2 => [W.minX + (c + 0.5) * TILE, W.minZ + (r + 0.5) * TILE];
const tileIndexOf = (x: number, z: number) => {
  const c = Math.min(tileCols - 1, Math.max(0, Math.floor((x - W.minX) / TILE)));
  const r = Math.min(tileRows - 1, Math.max(0, Math.floor((z - W.minZ) / TILE)));
  return { c, r, id: `${c}_${r}` };
};
interface TileData {
  c: number;
  r: number;
  near: BuildingMesh;
  far: BuildingMesh;
  info: number[];
  names: string[];
  props: number[];
  roads: RibbonMesh;
  trees: number[];
  count: number;
}
const tiles = new Map<string, TileData>();
const tileFor = (x: number, z: number) => {
  const t = tileIndexOf(x, z);
  let d = tiles.get(t.id);
  if (!d) {
    const o = tileOrigin(t.c, t.r);
    d = { c: t.c, r: t.r, near: new BuildingMesh(o, 0.02, 0.02), far: new BuildingMesh([0, 0], 0.1, 0.02), info: [], names: [], props: [], roads: new RibbonMesh(), trees: [], count: 0 };
    tiles.set(t.id, d);
  }
  return d;
};
// Building type codes (detail panel + picking).
const TYPES = ["building", "house", "apartments", "commercial", "office", "retail", "industrial", "warehouse", "school", "college", "university", "hospital", "religious", "transport", "hut", "civic", "hotel", "stadium"];
const typeCode = (b: string) => {
  const map: Record<string, string> = {
    residential: "apartments", detached: "house", bungalow: "house", villa: "house", terrace: "apartments", dormitory: "apartments",
    factory: "industrial", manufacture: "industrial", shed: "hut", garage: "hut", garages: "hut", kiosk: "hut", roof: "hut", cabin: "hut", toilets: "hut", construction: "building",
    temple: "religious", mosque: "religious", church: "religious", chapel: "religious", cathedral: "religious", shrine: "religious", gurudwara: "religious",
    train_station: "transport", transportation: "transport", hangar: "warehouse", supermarket: "retail", public: "civic", government: "civic", kindergarten: "school",
    grandstand: "stadium",
  };
  const t = map[b] ?? b;
  const i = TYPES.indexOf(t);
  return i < 0 ? 0 : i;
};
const STYLE = { low: 0, mid: 1, tower: 2, shed: 3, heritage: 4, dense: 5, school: 6, office: 7 } as const;
// Schools and offices (cities that highlight them): school types, any building on a school or college
// campus, office buildings and government offices.
const campuses: { ring: V2[]; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
if (F.highlightSchoolsAndOffices) {
  for (const e of layer("schools")) {
    if (e.type === "node") continue;
    for (const ring of areaRings(e).outers) {
      const xs = ring.map((p) => p[0]);
      const zs = ring.map((p) => p[1]);
      campuses.push({ ring, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) });
    }
  }
}
const onCampus = (p: V2) => campuses.some((c) => p[0] >= c.minX && p[0] <= c.maxX && p[1] >= c.minZ && p[1] <= c.maxZ && pointInRing(p[0], p[1], c.ring));
let schoolCount = 0;
let officeCount = 0;
let buildingCount = 0;
let estimatedCount = 0;
let farCount = 0;
const buildingDir = join(CACHE, "buildings");
const seenIds = new Set<number>();
const files = existsSync(buildingDir) ? readdirSync(buildingDir).filter((f) => f.endsWith(".json")) : [];
for (const f of files) {
  for (const e of loadElements(join(buildingDir, f))) {
    if (e.type === "node" || seenIds.has(e.id)) continue;
    seenIds.add(e.id);
    const t = e.tags ?? {};
    const { outers, inners } = areaRings(e);
    if (!outers.length) continue;
    const outerRaw = outers.sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)))[0];
    const areaM2 = Math.abs(signedArea(outerRaw)) * METRES_PER_UNIT ** 2;
    if (areaM2 < 14) continue;
    const outer = simplifyRing(outerRaw, areaM2 > 2000 ? 0.15 : 0.1);
    if (outer.length < 3) continue;
    const holes = inners.filter((h) => pointInRing(h[0][0], h[0][1], outerRaw)).map((h) => simplifyRing(h, 0.1)).filter((h) => h.length >= 3);
    const c = centroid(outer);
    const gi = G.index(c[0], c[1]);
    if (gi < 0) continue;
    // Height: tagged height, else levels × 3.1 m, else an estimate from type and footprint (flagged).
    const btype = t.building ?? "yes";
    const code = typeCode(btype);
    const r = hash01(e.id);
    let h = parseMetres(t.height);
    const levelsTag = parseLevels(t["building:levels"]);
    let estimated = false;
    if (h === null && levelsTag !== null) h = levelsTag * 3.1 + 1;
    if (h === null) {
      estimated = true;
      const T = TYPES[code];
      const range = (a: number, b: number) => a + (b - a) * r;
      if (T === "hut") h = range(3, 4.5);
      else if (T === "house") h = range(6, 9);
      else if (T === "industrial" || T === "warehouse") h = range(8, 14);
      else if (T === "religious") h = range(9, 16);
      else if (T === "transport" || T === "stadium") h = range(10, 18);
      else if (T === "school" || T === "college" || T === "university" || T === "hospital" || T === "civic") h = range(11, 18);
      else if (T === "retail") h = range(7, 13);
      else if (T === "apartments") h = areaM2 < 200 ? range(12, 22) : areaM2 < 800 ? range(20, 40) : range(30, 65);
      else if (T === "commercial" || T === "office" || T === "hotel") h = areaM2 < 300 ? range(12, 25) : range(18, 45);
      else h = areaM2 < 50 ? range(3.5, 6.5) : areaM2 < 150 ? range(6, 12) : areaM2 < 500 ? range(9, 20) : areaM2 < 2000 ? range(14, 30) : range(10, 22);
    }
    h = Math.max(3, Math.min(320, h!));
    if (estimated) estimatedCount++;
    const T = TYPES[code];
    const heritage = !!t.historic || !!t.heritage || t["building:architecture"] !== undefined;
    const school = F.highlightSchoolsAndOffices && (T === "school" || T === "college" || T === "university" || onCampus(c));
    const office = F.highlightSchoolsAndOffices && !school && (T === "office" || T === "civic" || t.office !== undefined);
    if (school) schoolCount++;
    if (office) officeCount++;
    const style = school
      ? STYLE.school
      : office
        ? STYLE.office
        : T === "industrial" || T === "warehouse" || (T === "transport" && h < 14)
        ? STYLE.shed
        : heritage
          ? STYLE.heritage
          : h >= 45 || ((T === "office" || T === "commercial") && h >= 25)
            ? STYLE.tower
            : areaM2 < 90 && h <= 7
              ? STYLE.dense
              : h <= 10
                ? STYLE.low
                : STYLE.mid;
    const shade = Math.floor(hash01(e.id, 7) * 255);
    const base = ground(c[0], c[1]) - 0.06;
    const top = base + 0.06 + h / METRES_PER_UNIT;
    const tile = tileFor(c[0], c[1]);
    if (!tile.near.add({ outer, holes, base, top, style, shade })) continue;
    const name = t.name ?? t["name:en"] ?? "";
    if (name) tile.names.push(name);
    tile.info.push(Math.round(h * 10), Math.min(255, Math.round(levelsTag ?? 0)) | (estimated ? 256 : 0), code, name ? tile.names.length : 0);
    tile.count++;
    buildingCount++;
    // Footprint shadow on the ground texture gives the overview its density.
    G.fill([outer, ...holes], paintFn(COLORS.building, C.building, 0.85));
    // Overview LOD: tall or large buildings (simplified harder).
    if (CITY.overviewBuildings && (h >= 22 || areaM2 >= 1800)) {
      const farOuter = simplifyRing(outerRaw, 0.5);
      if (farOuter.length >= 3 && tile.far.add({ outer: farOuter, holes: [], base, top, style, shade })) farCount++;
    }
    // Rooftop water tanks on low and mid-rise roofs (a Mumbai signature); deterministic.
    if (F.rooftopTanks && (style === STYLE.low || style === STYLE.mid || style === STYLE.dense) && hash01(e.id, 3) < (style === STYLE.dense ? 0.35 : 0.7)) {
      const n = areaM2 > 400 ? 2 + Math.floor(hash01(e.id, 4) * 3) : 1;
      for (let k = 0; k < n; k++) {
        const ox = (hash01(e.id, 10 + k) - 0.5) * Math.sqrt(areaM2) * 0.05;
        const oz = (hash01(e.id, 20 + k) - 0.5) * Math.sqrt(areaM2) * 0.05;
        if (!pointInRing(c[0] + ox, c[1] + oz, outer)) continue;
        tile.props.push(c[0] + ox, top, c[1] + oz, style === STYLE.dense ? 0 : k % 3 === 2 ? 1 : 0);
      }
    }
  }
}
log(`buildings: ${buildingCount} (${estimatedCount} with estimated height), ${farCount} in the overview LOD, ${tiles.size} tiles`);
if (F.highlightSchoolsAndOffices) log(`highlighted: ${schoolCount} school buildings (${campuses.length} campus outlines), ${officeCount} office buildings`);

// Minor streets (per tile, near LOD) and their paint in the ground texture.
const minorEls = lineLayer("minorRoads").filter((e): e is OsmWay => e.type === "way");
for (const way of minorEls) {
  if (isTunnel(way.tags)) continue;
  const pts = simplifyLine(toWorld(way.geometry ?? []), 0.08);
  if (pts.length < 2) continue;
  G.stroke(pts, 0.5, paintFn(COLORS.minor, C.road));
  if (!F.minorStreetMeshes) continue;
  const mid = pts[Math.floor(pts.length / 2)];
  tileFor(mid[0], mid[1]).roads.add(pts, { width: ROAD.minor.width, y: (x, z) => ground(x, z) + ROAD.minor.lift, tag: ROAD.minor.code, maxSegment: 8 });
}
log(`minor streets: ${minorEls.length}`);

// ─── 8. Trees ────────────────────────────────────────────────────────────────
// Kinds: 0 broadleaf, 1 palm, 2 mangrove, 3 forest canopy.
const farTrees = new Buf(Float32Array);
let treeCount = 0;
if (F.trees) {
  const step = 2.6;
  for (let z = W.minZ + step / 2; z < W.maxZ; z += step) {
    for (let x = W.minX + step / 2; x < W.maxX; x += step) {
      const jx = x + (hash01(Math.round(x * 13) * 7919 + Math.round(z * 7)) - 0.5) * step;
      const jz = z + (hash01(Math.round(z * 11) * 104729 + Math.round(x * 3), 2) - 0.5) * step;
      const i = G.index(jx, jz);
      if (i < 0 || isSea(i)) continue;
      const k = cls[i];
      const r = hash01(i, 5);
      let kind = -1;
      if (k === C.forest || k === C.reserve) kind = r < (k === C.forest ? 0.62 : 0.4) ? 3 : -1;
      else if (k === C.wetland) kind = r < 0.55 ? 2 : -1;
      else if (k === C.park) kind = r < 0.22 ? (hash01(i, 9) < 0.25 ? 1 : 0) : -1;
      else if (k === C.scrub) kind = r < 0.12 ? 0 : -1;
      else if (k === C.beach) kind = r < 0.05 && distToSea[i] * CELL > 3 ? 1 : -1;
      else if (k === C.land) kind = r < 0.018 ? (hash01(i, 11) < 0.3 ? 1 : 0) : -1;
      if (kind < 0) continue;
      const y = ground(jx, jz);
      const scale = 0.75 + hash01(i, 12) * 0.6;
      tileFor(jx, jz).trees.push(jx, y, jz, kind * 10 + Math.round(scale * 4));
      treeCount++;
      if ((kind === 3 && hash01(i, 13) < 0.06) || (kind === 2 && hash01(i, 13) < 0.05)) farTrees.push(jx, y, jz, kind * 10 + Math.round(scale * 4));
    }
  }
}
// Palms along the Queen's Necklace promenade.
for (const pts of necklace) {
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 3 - acc; d < L; d += 3) {
      const x = a[0] + ((b[0] - a[0]) * d) / L;
      const z = a[1] + ((b[1] - a[1]) * d) / L;
      const nx = -(b[1] - a[1]) / L;
      const nz = (b[0] - a[0]) / L;
      // Seaward side: whichever side is nearer the sea.
      const s1 = G.index(x + nx * 3, z + nz * 3);
      const side = s1 >= 0 && isSea(s1) ? 1 : -1;
      const px = x + nx * 1.4 * side;
      const pz = z + nz * 1.4 * side;
      tileFor(px, pz).trees.push(px, ground(px, pz), pz, 10 + 4);
      treeCount++;
    }
    acc = (acc + L) % 3;
  }
}
write("trees-far.bin", packGeoBin({}, { trees: farTrees.out() }));
log(`trees: ${treeCount} (near tiles), ${farTrees.count / 4} in the overview`);

// ─── 9. Write tiles ──────────────────────────────────────────────────────────
const tileIndex: { id: string; c: number; r: number; centre: V2; buildings: number; bytes: number }[] = [];
const farPos: Int16Array[] = [];
const farAttr: Uint8Array[] = [];
const farIdx: Uint32Array[] = [];
const farRanges: { id: string; vertexStart: number; vertexCount: number; indexStart: number; indexCount: number }[] = [];
let farVerts = 0;
let farIdxCount = 0;
let tileBytes = 0;
for (const [id, t] of tiles) {
  const o = tileOrigin(t.c, t.r);
  const near = t.near;
  // Minor roads are quantised like the buildings (scale 0.05 → ±1600 units around the tile centre).
  const rp = t.roads.pos.out();
  const rq = new Int16Array(rp.length);
  for (let i = 0; i < rp.length; i += 3) {
    rq[i] = Math.round((rp[i] - o[0]) / 0.05);
    rq[i + 1] = Math.round(rp[i + 1] / 0.02);
    rq[i + 2] = Math.round((rp[i + 2] - o[1]) / 0.05);
  }
  const tq = new Int16Array(t.trees.length);
  for (let i = 0; i < t.trees.length; i += 4) {
    tq[i] = Math.round((t.trees[i] - o[0]) / 0.02);
    tq[i + 1] = Math.round(t.trees[i + 1] / 0.02);
    tq[i + 2] = Math.round((t.trees[i + 2] - o[1]) / 0.02);
    tq[i + 3] = t.trees[i + 3];
  }
  const pq = new Int16Array(t.props.length);
  for (let i = 0; i < t.props.length; i += 4) {
    pq[i] = Math.round((t.props[i] - o[0]) / 0.02);
    pq[i + 1] = Math.round(t.props[i + 1] / 0.02);
    pq[i + 2] = Math.round((t.props[i + 2] - o[1]) / 0.02);
    pq[i + 3] = t.props[i + 3];
  }
  const bin = packGeoBin(
    { id, origin: o, scale: { building: [0.02, 0.02], road: [0.05, 0.02], point: [0.02, 0.02] }, names: t.names, types: TYPES },
    {
      bPos: near.pos.out(),
      bAttr: near.attr.out(),
      bIdx: indices(near.idx.out()),
      bTri: near.triStart.out(),
      bInfo: new Uint16Array(t.info),
      rPos: rq,
      rUv: t.roads.uv.out(),
      rIdx: indices(t.roads.idx.out()),
      props: pq,
      trees: tq,
    },
  );
  const bytes = write(`tiles/${id}.bin`, bin);
  tileBytes += bytes;
  tileIndex.push({ id, c: t.c, r: t.r, centre: o, buildings: t.count, bytes });
  if (t.far.verts > 0) {
    const p = t.far.pos.out();
    const ix = t.far.idx.out();
    farRanges.push({ id, vertexStart: farVerts, vertexCount: t.far.verts, indexStart: farIdxCount, indexCount: ix.length });
    farPos.push(p);
    farAttr.push(t.far.attr.out());
    farIdx.push(ix);
    farVerts += t.far.verts;
    farIdxCount += ix.length;
  }
}
const concat = <T extends Int16Array | Uint8Array | Uint32Array>(parts: T[], Ctor: new (n: number) => T): T => {
  const out = new Ctor(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
const farBytes = write("buildings-far.bin", packGeoBin({ scale: [0.1, 0.02], ranges: farRanges }, { pos: concat(farPos, Int16Array), attr: concat(farAttr, Uint8Array), idx: indices(concat(farIdx, Uint32Array)) }));
log(`tiles: ${(tileBytes / 1e6).toFixed(1)} MB across ${tiles.size}; overview buildings ${(farBytes / 1e6).toFixed(1)} MB`);

// ─── 10. Ground texture ──────────────────────────────────────────────────────
const groundBytes = write("ground.png", encodePng(G.w, G.h, 3, rgb));
if (CITY.smallGround) {
  const w2 = Math.floor(G.w / 2);
  const h2 = Math.floor(G.h / 2);
  const small = new Uint8Array(w2 * h2 * 3);
  for (let y = 0; y < h2; y++)
    for (let x = 0; x < w2; x++)
      for (let ch = 0; ch < 3; ch++) {
        const s = (a: number, b: number) => rgb[((y * 2 + b) * G.w + x * 2 + a) * 3 + ch];
        small[(y * w2 + x) * 3 + ch] = (s(0, 0) + s(1, 0) + s(0, 1) + s(1, 1)) >> 2;
      }
  write("ground-2k.png", encodePng(w2, h2, 3, small));
}
log(`ground texture: ${(groundBytes / 1e6).toFixed(1)} MB`);

// ─── 11. Coast walls (the diorama edge) ──────────────────────────────────────
if (!F.coast) write("coast.bin", packGeoBin({}, { pos: new Float32Array(0), idx: new Uint32Array(0) }));
else {
  const step = 4; // ground cells per contour cell
  const cw = Math.floor(G.w / step);
  const ch = Math.floor(G.h / step);
  const landAt = (x: number, y: number) => {
    let land = 0;
    for (let dy = 0; dy < step; dy++) for (let dx = 0; dx < step; dx++) land += isSea((y * step + dy) * G.w + x * step + dx) ? 0 : 1;
    return land * 2 >= step * step;
  };
  const rings = contourRings(cw, ch, landAt);
  const pos = new Buf(Float32Array);
  const idx = new Buf(Uint32Array);
  let verts = 0;
  let segments = 0;
  for (const ring of rings) {
    const world = ring.map(([x, y]) => [W.minX + (x + 0.5) * step * CELL, W.minZ + (y + 0.5) * step * CELL] as V2);
    if (Math.abs(signedArea(world)) < 4) continue;
    const simple = simplifyLine(world, 0.6);
    for (let k = 1; k < simple.length; k++) {
      let a = simple[k - 1];
      let b = simple[k];
      // Face the wall toward the sea.
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const probe = G.index(mx + nx * 3, mz + nz * 3);
      if (probe >= 0 && !isSea(probe)) [a, b] = [b, a];
      const ya = Math.max(0.05, ground(a[0], a[1]));
      const yb = Math.max(0.05, ground(b[0], b[1]));
      pos.push(a[0], ya, a[1], b[0], yb, b[1], b[0], -0.9, b[1], a[0], -0.9, a[1]);
      idx.push(verts, verts + 2, verts + 1, verts, verts + 3, verts + 2);
      verts += 4;
      segments++;
    }
  }
  write("coast.bin", packGeoBin({}, { pos: pos.out(), idx: indices(idx.out()) }));
  log(`coast walls: ${rings.length} rings, ${segments} segments`);
}

// ─── 12. Zones (land-only Voronoi) ───────────────────────────────────────────
const ZCELL = 8;
if (!F.zones) {
  write("zones.png", encodePng(1, 1, 1, new Uint8Array(1)));
  write("zones.json", json({ cell: ZCELL, cols: 1, rows: 1, x0: W.minX, z0: W.minZ, method: "No air-quality zones for this city", zones: [] }));
} else {
const ZONES = F.zones.anchors;
const zw = Math.ceil(W.width / ZCELL);
const zh = Math.ceil(W.depth / ZCELL);
const zoneMap = new Uint8Array(zw * zh);
const anchors = ZONES.map((z) => project(z.lat, z.lon));
const MAX_ZONE_REACH = F.zones.reachUnits; // Mumbai: 380 = 3.8 km; farther land stays outside every zone
for (let y = 0; y < zh; y++)
  for (let x = 0; x < zw; x++) {
    const wx = W.minX + (x + 0.5) * ZCELL;
    const wz = W.minZ + (y + 0.5) * ZCELL;
    const gi = G.index(wx, wz);
    if (gi < 0 || isSea(gi)) continue;
    let best = -1;
    let bd = MAX_ZONE_REACH;
    anchors.forEach((a, k) => {
      const d = Math.hypot(a[0] - wx, a[1] - wz);
      if (d < bd) {
        bd = d;
        best = k;
      }
    });
    zoneMap[y * zw + x] = best + 1;
  }
write("zones.png", encodePng(zw, zh, 1, zoneMap));
const zonesOut = ZONES.map((z, k) => {
  const rings = contourRings(zw, zh, (x, y) => zoneMap[y * zw + x] === k + 1);
  let cells = 0;
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < zoneMap.length; i++)
    if (zoneMap[i] === k + 1) {
      cells++;
      sx += W.minX + ((i % zw) + 0.5) * ZCELL;
      sz += W.minZ + (Math.floor(i / zw) + 0.5) * ZCELL;
    }
  const world = rings
    .map((r) => simplifyLine(r.map(([x, y]) => [W.minX + (x + 0.5) * ZCELL, W.minZ + (y + 0.5) * ZCELL] as V2), 2.5))
    .filter((r) => r.length >= 4 && Math.abs(signedArea(r)) > 400)
    .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
  const neighbours = new Set<string>();
  for (let y = 0; y < zh; y++)
    for (let x = 0; x < zw - 1; x++) {
      const a = zoneMap[y * zw + x];
      const b = zoneMap[y * zw + x + 1];
      const c = y < zh - 1 ? zoneMap[(y + 1) * zw + x] : 0;
      if (a === k + 1 && b && b !== a) neighbours.add(ZONES[b - 1].id);
      if (b === k + 1 && a && a !== b) neighbours.add(ZONES[a - 1].id);
      if (a === k + 1 && c && c !== a) neighbours.add(ZONES[c - 1].id);
      if (c === k + 1 && a && a !== c) neighbours.add(ZONES[a - 1].id);
    }
  const anchor = anchors[k];
  return {
    id: z.id,
    index: k + 1,
    anchor,
    centroid: cells ? ([sx / cells, sz / cells] as V2) : anchor,
    areaKm2: round((cells * ZCELL * ZCELL * METRES_PER_UNIT ** 2) / 1e6, 2),
    radius: round(Math.sqrt((cells * ZCELL * ZCELL) / Math.PI), 1),
    labelY: round(ground(anchor[0], anchor[1]) + 2.5, 2),
    boundary: world.slice(0, 3),
    neighbours: [...neighbours],
  };
});
write("zones.json", json({ cell: ZCELL, cols: zw, rows: zh, x0: W.minX, z0: W.minZ, method: `Land-only Voronoi of the zone anchors, ${MAX_ZONE_REACH * METRES_PER_UNIT / 1000} km reach`, zones: zonesOut }));
log(`zones: ${zonesOut.length}, ${zonesOut.filter((z) => z.areaKm2 === 0).length} without land`);

// Cross-check zone anchors against OSM place nodes of the same name.
{
  const places = layer("places").filter((e): e is OsmNode => e.type === "node");
  for (const z of ZONES) {
    const key = z.name.toLowerCase().replace(/ \(.*\)/, "");
    const hits = places.filter((p) => (p.tags?.name ?? "").toLowerCase() === key || (p.tags?.["name:en"] ?? "").toLowerCase() === key);
    if (!hits.length) continue;
    const d = Math.min(...hits.map((p) => Math.hypot(...(project(p.lat, p.lon).map((v, i) => v - project(z.lat, z.lon)[i]) as V2)))) * METRES_PER_UNIT;
    if (d > 1500) console.warn(`  zone ${z.id}: OSM place "${z.name}" is ${(d / 1000).toFixed(1)} km from the anchor`);
  }
}
}

// ─── 13. Landmarks (positions verified against OSM where found) ──────────────
if (!F.landmarks) write("landmarks.json", json({ landmarks: [], seaLink: [], runways: runways.map((r) => ({ ref: r.ref, width: r.width, pts: r.pts.flat() })) }));
else {
  const els = layer("landmarks");
  const out = F.landmarks.map((l) => {
    const fb = project(l.fallback[0], l.fallback[1]);
    let best: { at: V2; d: number; osm: string } | null = null;
    for (const e of els) {
      const n = e.tags?.name ?? "";
      const en = e.tags?.["name:en"] ?? "";
      if (!l.match.test(n) && !l.match.test(en)) continue;
      let at: V2 | null = null;
      if (e.type === "node") at = project(e.lat, e.lon);
      else {
        const { outers } = areaRings(e);
        if (outers.length) at = centroid(outers[0]);
        else if (e.type === "way" && e.geometry?.length) {
          const pts = toWorld(e.geometry);
          at = pts[Math.floor(pts.length / 2)];
        }
      }
      if (!at) continue;
      const d = Math.hypot(at[0] - fb[0], at[1] - fb[1]);
      if (d < 200 && (!best || d < best.d)) best = { at, d, osm: `${e.type}/${e.id}` };
    }
    const at = best?.at ?? fb;
    return { id: l.id, name: l.name, kind: l.kind, zone: l.zone, description: l.description, at, y: ground(at[0], at[1]), verified: !!best, osm: best?.osm ?? null };
  });
  write("landmarks.json", json({ landmarks: out, seaLink: seaLink.map((p) => p.flat()), runways: runways.map((r) => ({ ref: r.ref, width: r.width, pts: r.pts.flat() })) }));
  log(`landmarks: ${out.filter((l) => l.verified).length}/${out.length} verified against OSM (${out.filter((l) => !l.verified).map((l) => l.id).join(", ") || "all"})`);
}

/** Binary min-heap of (priority, value) pairs. */
class MinHeap {
  private p: number[] = [];
  private v: number[] = [];
  get size() {
    return this.p.length;
  }
  push(priority: number, value: number) {
    const { p, v } = this;
    p.push(priority);
    v.push(value);
    let i = p.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (p[up] <= p[i]) break;
      [p[up], p[i]] = [p[i], p[up]];
      [v[up], v[i]] = [v[i], v[up]];
      i = up;
    }
  }
  pop(): number {
    const { p, v } = this;
    const top = v[0];
    const lp = p.pop()!;
    const lv = v.pop()!;
    if (p.length) {
      p[0] = lp;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < p.length && p[l] < p[m]) m = l;
        if (r < p.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [p[m], p[i]] = [p[i], p[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}

// ─── 14. Maritime paths (water-only, A* on a coarse grid) ────────────────────
if (!F.maritime) write("maritime.json", json({ routes: [], anchorages: [] }));
else {
  const M = F.maritime;
  const MC = 6;
  const mw = Math.ceil(W.width / MC);
  const mh = Math.ceil(W.depth / MC);
  const water = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++)
    for (let x = 0; x < mw; x++) {
      const gi = G.index(W.minX + (x + 0.5) * MC, W.minZ + (y + 0.5) * MC);
      water[y * mw + x] = gi >= 0 && isSea(gi) && distToLand[gi] * CELL > 5 ? 1 : 0;
    }
  const cellAt = (p: V2) => {
    let x = Math.round((p[0] - W.minX) / MC - 0.5);
    let y = Math.round((p[1] - W.minZ) / MC - 0.5);
    // Snap to the nearest water cell.
    for (let r = 0; r < 40; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < mw && yy < mh && water[yy * mw + xx]) {
            x = xx;
            y = yy;
            return y * mw + x;
          }
        }
    return y * mw + x;
  };
  const astar = (a: V2, b: V2): V2[] | null => {
    const s = cellAt(a);
    const t = cellAt(b);
    const g = new Float32Array(mw * mh).fill(Infinity);
    const prev = new Int32Array(mw * mh).fill(-1);
    const closed = new Uint8Array(mw * mh);
    const heap = new MinHeap();
    heap.push(0, s);
    g[s] = 0;
    const tx = t % mw;
    const ty = Math.floor(t / mw);
    const hfn = (i: number) => Math.hypot((i % mw) - tx, Math.floor(i / mw) - ty);
    while (heap.size) {
      const cur = heap.pop();
      if (cur === t) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % mw;
      const cy = Math.floor(cur / mw);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh) continue;
          const n = ny * mw + nx;
          if (!water[n] || closed[n]) continue;
          const ng = g[cur] + Math.hypot(dx, dy);
          if (ng < g[n]) {
            g[n] = ng;
            prev[n] = cur;
            heap.push(ng + hfn(n), n);
          }
        }
    }
    if (prev[t] < 0) return null;
    const path: V2[] = [];
    for (let i = t; i >= 0; i = prev[i]) path.push([W.minX + ((i % mw) + 0.5) * MC, W.minZ + (Math.floor(i / mw) + 0.5) * MC]);
    return simplifyLine(path.reverse(), 2.5);
  };
  const routes = M.routes
    .map((r) => ({ ...r, from: project(...r.from), to: project(...r.to) }))
    .map((r) => ({ ...r, path: astar(r.from as V2, r.to as V2) }))
    .filter((r) => r.path && r.path.length >= 2)
    .map((r) => ({ id: r.id, kind: r.kind, name: r.name, path: r.path!.flat() }));
  const anchorages = M.anchorages.map((p) => project(p[0], p[1])).filter((p) => {
    const gi = G.index(p[0], p[1]);
    return gi >= 0 && isSea(gi);
  });
  write("maritime.json", json({ routes, anchorages }));
  log(`maritime: ${routes.length} water-only routes, ${anchorages.length} anchored ships`);
}

// ─── 15. Meta ────────────────────────────────────────────────────────────────
write(
  "meta.json",
  JSON.stringify(
    {
      version: 1,
      city: CITY.id,
      generatedAt: new Date().toISOString(),
      projection: { kind: "local-equirectangular", origin: CITY.origin, metresPerUnit: METRES_PER_UNIT, axes: "+x east, −z north" },
      terrain: { base: CITY.terrainBase, baseMetresAboveSeaLevel: Math.round(terrainBaseM * 10) / 10 },
      world: W,
      ground: { width: G.w, height: G.h, cell: CELL, shoreScale: SHORE_SCALE },
      binaries: CITY.gzipBinaries ? "gzip" : "plain",
      tile: { size: TILE, cols: tileCols, rows: tileRows, index: tileIndex.sort((a, b) => a.id.localeCompare(b.id)) },
      counts: { buildings: buildingCount, estimatedHeights: estimatedCount, overviewBuildings: farCount, trees: treeCount, lakes: lakes.length, majorRoads: roadEls.length, minorRoads: minorEls.length, railWays: railGraph.length, undergroundMetroWays: undergroundWays, stations: stations.length, schoolBuildings: schoolCount, officeBuildings: officeCount },
      attribution: CITY.attribution,
      notes: [
        "Building heights come from OSM height / building:levels where tagged; all others are estimated from building type and footprint and flagged as estimated.",
        "Trees, rooftop tanks, street lights and moving vehicles are illustrative props placed from land use, not surveyed objects.",
        `Terrain heights are exaggerated ${TERRAIN_EXAGGERATION}× and smoothed to remove building spikes from the surface model.`,
        ...(CITY.terrainBase === "lowest-point" ? [`Terrain heights are measured from the area's lowest point (${terrainBaseM.toFixed(0)} m above sea level).`] : []),
        ...(F.undergroundMetro ? ["Underground metro lines are drawn at street level, dashed."] : []),
        ...(F.highlightSchoolsAndOffices ? ["Schools: school, college and university buildings and any building on a school or college campus. Offices: office and government buildings."] : []),
      ],
    },
    null,
    1,
  ),
);
// The output directory is rebuilt from scratch, including the optional street graph.
if (CITY.id === "delhi") await import("../delhi/build-streets.ts");
log("done");
