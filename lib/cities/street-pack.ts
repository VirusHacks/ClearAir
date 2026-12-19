/**
 * District street packs (gzip JSON under /geo/streets/), loaded once and shared by the full
 * district scene and the small previews on Start, Shelter and Trip. Callers that leave before
 * the load finishes just ignore the result; the download itself is shared.
 */
import { districtFile, type StreetPack } from "./streets";

const KEEP = 3;
const packs = new Map<string, Promise<StreetPack>>();

async function fetchPack(id: string): Promise<StreetPack> {
  const res = await fetch(districtFile(id));
  if (!res.ok || !res.body) throw new Error("Missing map");
  const body = (await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).json()) as StreetPack;
  if (body.id !== id || !body.roads?.length) throw new Error("Invalid map");
  return body;
}

export function loadStreetPack(id: string): Promise<StreetPack> {
  const cached = packs.get(id);
  if (cached) {
    // Most recently used goes last, so the oldest is evicted first.
    packs.delete(id);
    packs.set(id, cached);
    return cached;
  }
  const load = fetchPack(id);
  packs.set(id, load);
  load.catch(() => {
    if (packs.get(id) === load) packs.delete(id);
  });
  while (packs.size > KEEP) packs.delete(packs.keys().next().value!);
  return load;
}
