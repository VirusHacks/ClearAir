/** Offline hillshade for the SVG overview, from the same public terrarium
 * elevation tiles as the pilot. Matches lib/cold/overview.ts exactly. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "./lib/png.ts";

const z = 10,
  n = 2 ** z,
  dir = ".cache/geo/overview",
  size = 512;
mkdirSync(dir, { recursive: true });
const tx = (lon: number) => ((lon + 180) / 360) * n;
const ty = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * n) / 2;
const data = new Map<string, ReturnType<typeof decodePng>>();
for (let x = Math.floor(tx(76.83)); x <= tx(77.35); x++)
  for (let y = Math.floor(ty(28.9)); y <= ty(28.4); y++) {
    const path = dir + "/" + x + "-" + y + ".png";
    if (!existsSync(path)) {
      const res = await fetch("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" + z + "/" + x + "/" + y + ".png");
      if (!res.ok) throw new Error("Could not read terrain");
      writeFileSync(path, Buffer.from(await res.arrayBuffer()));
    }
    data.set(x + "-" + y, decodePng(readFileSync(path)));
  }
const heights = new Float32Array(size * size),
  pixels = new Uint8Array(size * size);
for (let i = 0; i < heights.length; i++) {
  const x = tx(76.83 + ((i % size) / size) * 0.52),
    y = ty(28.9 - (Math.floor(i / size) / size) * 0.5);
  const tile = data.get(Math.floor(x) + "-" + Math.floor(y))!;
  const at = (Math.floor((y % 1) * 256) * 256 + Math.floor((x % 1) * 256)) * tile.channels;
  heights[i] = tile.data[at] * 256 + tile.data[at + 1] - 32768 + tile.data[at + 2] / 256;
}
for (let i = 0; i < heights.length; i++) {
  const diff = heights[i - size - 1] - heights[i + size + 1];
  pixels[i] = Math.max(0, Math.min(255, 135 + (diff || 0) * 6 + (heights[i] - 220) * 0.8));
}
writeFileSync("public/geo/relief.png", encodePng(size, size, 1, pixels));
