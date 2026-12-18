"use client";

/**
 * The Delhi 3D map, full screen, with the trip and its air: the route, smog,
 * fog and stations (the scene reads store/plan-store.ts), a legend and the
 * contrast slider. The canvas is hidden from screen readers; what it shows is
 * also in the legend (and the card, Stage 5).
 */
import { useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { SMOG_COLOR, smogOpacity } from "@/lib/design/tokens";
import { MAP_TEXT } from "@/lib/plan/copy";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { airView, tripFromParams, usePlanStore } from "@/store/plan-store";
import { DELHI_VIEW } from "../world/geo/city";
import { AirLegend } from "./AirLegend";
import { AirSlider } from "./AirSlider";
import { MapLabels } from "./MapLabels";

const GeoCanvas = dynamic(() => import("../world/geo/GeoCanvas"), { ssr: false });

/**
 * Testing only (the trip input is Stage 5): /app?from=lat,lon&to=lat,lon[&mode=…]
 * loads a trip; development builds also pass &fixture=… to the API. Otherwise the
 * remembered trip, if any, is loaded.
 */
function useTripFromUrl() {
  useEffect(() => {
    const store = usePlanStore.getState();
    const fromUrl = tripFromParams(new URLSearchParams(window.location.search));
    if (fromUrl) {
      store.setTrip(fromUrl.trip);
      store.setFixture(fromUrl.fixture);
    }
    void usePlanStore.getState().load();
  }, []);
}

/** The sky behind the city takes the smog's brown, as strongly as the haze over the city. */
function SkyHaze() {
  const answer = usePlanStore((s) => s.answer);
  const slider = usePlanStore((s) => s.slider);
  const pm25 = useMemo(() => airView(answer, slider)?.pm25 ?? null, [answer, slider]);
  return <div className="absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none" style={{ background: SMOG_COLOR, opacity: smogOpacity(pm25) }} />;
}

export default function DelhiMap() {
  useTripFromUrl();
  const status = usePlanStore((s) => s.status);
  return (
    <main className="aq-app ca-map fixed inset-0 overflow-hidden">
      <div className="aq-sky" aria-hidden>
        <div className="aq-sky__day" style={{ opacity: 1 }} />
        <SkyHaze />
      </div>
      <div className="absolute inset-0 z-10" aria-hidden>
        <GeoCanvas city={DELHI_VIEW} store={useDelhiMapStore} fallbackText={MAP_TEXT.unavailable} />
      </div>
      <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden">
        <MapLabels />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center p-3">
        <AirLegend />
        {status === "loading" && <p className="aq-panel px-2 py-1 text-[12px]">{MAP_TEXT.loading}</p>}
        {status === "error" && <p className="aq-panel px-2 py-1 text-[12px]">{MAP_TEXT.failed}</p>}
        {status === "empty" && <p className="aq-panel px-2 py-1 text-[12px] text-[var(--ink-2)]">{MAP_TEXT.noTrip}</p>}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1 p-3">
        <AirSlider />
        <p className="self-end rounded bg-[var(--panel-solid)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-2)]">{DELHI_VIEW.attribution}</p>
      </div>
    </main>
  );
}
