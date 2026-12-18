"use client";

/**
 * Fog: a cool grey-blue veil lying on the ground, without particles, from the
 * visibility forecast (lib/design/tokens.ts: fogOpacity). The forecast is one
 * series for the whole city, so the veil covers the whole pilot area evenly;
 * it is never varied by street. Fog is drawn apart from smog and never
 * changes the air: no visibility data draws no veil (the legend says so).
 */
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FOG_COLOR, fogOpacity } from "@/lib/design/tokens";
import { useAirView } from "./air";
import type { GeoAssets } from "./assets";
import { terrainSheet } from "./sheets";

/** Heights of the veil's layers above the ground, world units (1 = 10 m). */
const LAYERS = [0.6, 1.4, 2.4, 3.6, 5.2];

export function Fog({ assets }: { assets: GeoAssets }) {
  const view = useAirView();
  const invalidate = useThree((s) => s.invalidate);
  const opacity = fogOpacity(view?.visibilityM ?? null);
  const geos = useMemo(() => LAYERS.map((lift) => terrainSheet(assets, lift)), [assets]);
  // Each layer carries an equal share, so the stack adds up to the token's opacity.
  const per = 1 - Math.pow(1 - opacity, 1 / LAYERS.length);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: FOG_COLOR, transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide }), []);

  useEffect(() => {
    mat.opacity = per;
    invalidate();
  }, [mat, per, invalidate]);
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);

  if (opacity <= 0) return null;
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} renderOrder={17 + i} />
      ))}
    </group>
  );
}
