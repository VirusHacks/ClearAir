/** Build the optional preview graph from the same OSM ways as the Delhi mesh. */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { delhiToWorld, DELHI_WORLD as world } from "../../lib/cities/delhi-bounds.ts";
import { packGeoBin } from "../../lib/cities/geo-bin.ts";

interface Way {
  nodes: number[];
  geometry: { lat: number; lon: number }[];
  tags: Record<string, string>;
}
const ids = new Map<number, number>();
const names = new Map<string, number>();
const edges: number[] = [];
const xz: number[] = [];
for (const layer of ["roads", "minorRoads"]) {
  const ways: Way[] = JSON.parse(readFileSync(`.cache/geo/delhi/${layer}.json`, "utf8")).elements;
  for (const { nodes, geometry, tags } of ways) {
    if (!geometry || tags.tunnel === "yes" || ["private", "no"].includes(tags.access)) continue;
    const name = tags["name:en"] || tags.name || "";
    if (!names.has(name)) names.set(name, names.size);
    const reverse = tags.oneway === "-1";
    const one = reverse || ["yes", "1", "true"].includes(tags.oneway) || tags.junction === "roundabout";
    const flags =
      Number(one) |
      (tags.highway.startsWith("motorway") || tags.foot === "no" ? 2 : 0) |
      (["motorway", "trunk", "primary", "secondary"].includes(tags.highway) ? 4 : 0) |
      (tags.bridge === "yes" ? 8 : 0);
    let prev: number | undefined;
    geometry.forEach(({ lat, lon }, i) => {
      const [x, z] = delhiToWorld(lat, lon);
      if (x < world.minX || x > world.maxX || z < world.minZ || z > world.maxZ) {
        prev = undefined;
        return;
      }
      if (!ids.has(nodes[i])) {
        ids.set(nodes[i], ids.size);
        xz.push(Math.round(x * 50), Math.round(z * 50));
      }
      const at = ids.get(nodes[i])!;
      if (prev !== undefined && prev !== at) edges.push(reverse ? at : prev, reverse ? prev : at, names.get(name)!, flags);
      prev = at;
    });
  }
}
if (ids.size > 65535 || names.size > 65535) throw new Error("Street graph exceeds 16-bit indices");
const bytes = packGeoBin(
  { names: [...names.keys()], attribution: "© OpenStreetMap contributors (ODbL)", scale: 0.02 },
  {
    xz: Int16Array.from(xz),
    edges: Uint16Array.from(edges),
  },
);
writeFileSync("public/geo/delhi/streets.bin.gz", gzipSync(bytes, { level: 9 }));
console.log(ids.size, "nodes", edges.length / 4, "edges");
