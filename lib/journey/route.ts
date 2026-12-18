import { getBin } from "@/components/world/geo/assets";
import { delhiToWorld } from "@/lib/cities/delhi-bounds";
import { DELHI_METRO } from "@/lib/plan/metro";
import { nearestMetro } from "@/lib/plan/route";
import type { TripAnswer } from "@/lib/plan/types";
import type { GeoPoint } from "@/types/api";
import { insetRoads, buildTrack, graphFrom, joinMetro, streetPath } from "./path";

let network: ReturnType<typeof graphFrom> | undefined;
const world = (p: GeoPoint) => delhiToWorld(p.lat, p.lon);

/** The preview is local to the device. No trip coordinates are sent to a routing provider. */
export async function previewRoute({ trip }: TripAnswer) {
  if (!network) {
    const { arrays, header } = await getBin("/geo/delhi", "streets.bin.gz");
    network = graphFrom({ xz: arrays.xz, edges: arrays.edges, names: header.names as string[], scale: Number(header.scale) });
  }
  const { from, to, mode, legs } = trip;
  if (mode === "metro" && legs.some((leg) => leg.mode === "metro")) {
    const a = nearestMetro(from, DELHI_METRO)?.station;
    const b = nearestMetro(to, DELHI_METRO)?.station;
    if (!a || !b) return null;
    const first = streetPath(network, world(from), world(a), true);
    const last = streetPath(network, world(b), world(to), true);
    return first && last ? joinMetro(first, last, `${a.name} → ${b.name}`) : null;
  }
  const points = streetPath(network, world(from), world(to), mode === "walk" || mode === "metro");
  return points && buildTrack(points);
}

export function previewStreets(x: number, z: number) {
  return network ? insetRoads(network, x, z) : "";
}
