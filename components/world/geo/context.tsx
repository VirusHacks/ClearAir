"use client";

/**
 * The city being drawn and its store, handed to every part of the scene.
 * Provided inside the <Canvas>, so the scene never reaches for a particular
 * city's store or projection.
 */
import { createContext, useContext, type ReactNode } from "react";
import type { GeoStore } from "@/store/geo-scene";
import type { GeoCityView } from "./city";

const CityCtx = createContext<GeoCityView | null>(null);
const StoreCtx = createContext<GeoStore | null>(null);

export function GeoProvider({ city, store, children }: { city: GeoCityView; store: GeoStore; children: ReactNode }) {
  return (
    <CityCtx.Provider value={city}>
      <StoreCtx.Provider value={store}>{children}</StoreCtx.Provider>
    </CityCtx.Provider>
  );
}

export function useGeoCity(): GeoCityView {
  const c = useContext(CityCtx);
  if (!c) throw new Error("useGeoCity outside GeoProvider");
  return c;
}

export function useGeoStore(): GeoStore {
  const s = useContext(StoreCtx);
  if (!s) throw new Error("useGeoStore outside GeoProvider");
  return s;
}
