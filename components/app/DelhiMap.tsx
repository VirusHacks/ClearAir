"use client";

/**
 * The Delhi 3D map, full screen: real geography from OpenStreetMap (streets,
 * buildings, metro, schools and offices). The canvas is hidden from screen
 * readers; everything it will show is also on the card (Stage 5).
 */
import dynamic from "next/dynamic";
import { MAP_TEXT } from "@/lib/plan/copy";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { DELHI_VIEW } from "../world/geo/city";

const GeoCanvas = dynamic(() => import("../world/geo/GeoCanvas"), { ssr: false });

export default function DelhiMap() {
  return (
    <main className="aq-app fixed inset-0 overflow-hidden">
      <div className="aq-sky" aria-hidden>
        <div className="aq-sky__day" style={{ opacity: 1 }} />
      </div>
      <div className="absolute inset-0 z-10" aria-hidden>
        <GeoCanvas city={DELHI_VIEW} store={useDelhiMapStore} fallbackText={MAP_TEXT.unavailable} />
      </div>
      <p className="pointer-events-none absolute bottom-1 right-2 z-20 rounded bg-[var(--panel)]/80 px-1.5 py-0.5 text-[10.5px] text-[var(--muted)]">{DELHI_VIEW.attribution}</p>
    </main>
  );
}
