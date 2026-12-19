"use client";

/** Which Delhi 3D pack the map shows: the central pilot, or a district pack opened from the overview. */
import { create } from "zustand";

export const useGeoPack = create<{ pack: string; setPack(pack: string): void }>((set) => ({
  pack: "central",
  setPack: (pack) => set({ pack }),
}));
