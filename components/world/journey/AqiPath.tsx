"use client";

import { useEffect, useMemo } from "react";
import { Line } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { nearestSample, trackAt, type Track, type XZ } from "@/lib/journey/path";
import { segmentColour } from "@/lib/journey/winter";
import { useAirView } from "../geo/air";
import type { GeoAssets } from "../geo/assets";
import { groundY } from "../geo/geo";

/**
 * The preview path coloured by the planner's reading at each nearby sample, for the hour on screen.
 * Stretches farther than 500 m from any sample, or without a reliable reading, stay grey.
 */
export function AqiPath({ track, assets, points }: { track: Track; assets: GeoAssets; points: XZ[] }) {
  const view = useAirView();
  const invalidate = useThree((s) => s.invalidate);
  const path = useMemo(() => {
    const out: { p: [number, number, number]; sample: number }[] = [];
    // One vertex about every 15 m keeps turns smooth without thousands of points.
    for (let d = 0; d <= track.length; d += 1.5) {
      const at = trackAt(track, d);
      out.push({ p: [at.x, groundY(assets.terrain, at.x, at.z) + 0.16, at.z], sample: nearestSample(points, at.x, at.z) });
    }
    return out;
  }, [track, assets, points]);
  const colours = useMemo(
    () => path.map(({ sample }) => new THREE.Color(segmentColour(sample < 0 ? null : (view?.samples[sample]?.aqi ?? null)))),
    [path, view],
  );
  useEffect(() => invalidate(), [colours, invalidate]);
  if (path.length < 2) return null;
  return <Line points={path.map((v) => v.p)} vertexColors={colours} lineWidth={7} transparent opacity={0.88} toneMapped={false} />;
}
