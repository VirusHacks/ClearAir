"use client";

/** The Mumbai 3D world: the shared geography renderer with Mumbai's assets, features and store. */
import { useMumbaiStore } from "@/store/mumbai-store";
import type { GeoAssets } from "../world/geo/assets";
import { MUMBAI_VIEW } from "../world/geo/city";
import GeoCanvas from "../world/geo/GeoCanvas";
import { groundY } from "../world/geo/geo";
import { setGeoIndex } from "./navigation";

const publishIndex = (a: GeoAssets) =>
  setGeoIndex({ zones: a.zones.zones, landmarks: a.landmarks.landmarks, world: a.meta.world, groundAt: (x, z) => groundY(a.terrain, x, z) });

export default function MumbaiCanvas() {
  return <GeoCanvas city={MUMBAI_VIEW} store={useMumbaiStore} fallbackText="Mumbai could not be rendered in this browser. The data panels still work." onIndex={publishIndex} />;
}
