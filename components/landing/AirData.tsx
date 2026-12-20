"use client";

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEMO_DATASET } from "@/data/demo-zones";
import { demoReadings } from "@/lib/landing-data";
import { liveReadings } from "@/lib/live-data/readings";
import type { ZoneDataset, ZoneReading } from "@/types/air-quality";
import type { LiveSnapshot } from "@/types/live";

interface AirData {
  now: Date | null;
  dataset: ZoneDataset;
  /** Live readings (CPCB / DPCC stations) once loaded; the bundled sample until then. */
  readings: ZoneReading[];
  /** The live snapshot, or null while loading / offline. */
  live: LiveSnapshot | null;
  /** True once live readings are on screen. */
  verified: boolean;
  /** Fixed sample readings for the scripted watch-journey replay (a product walkthrough, not live data). */
  journeyReadings: ZoneReading[];
}

const AirDataContext = createContext<AirData | null>(null);

/**
 * Renders on the server with the bundled sample (so the page is complete
 * without JavaScript), then swaps in the live snapshot from the same pipeline
 * the 3D map uses.
 */
export function AirDataProvider({ children }: { children: ReactNode }) {
  const [live, setLive] = useState<LiveSnapshot | null>(null);

  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      setNow(new Date());
      try {
        const res = await fetch("/api/air-quality/live", { signal: ctrl.signal });
        if (!res.ok) return;
        const body: LiveSnapshot = await res.json();
        if (body?.version === 1 && Array.isArray(body.zones)) setLive(body);
      } catch {
        // Keep the last fresh snapshot or the labelled sample.
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 900_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      ctrl.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const value = useMemo(() => {
    const sample = demoReadings(DEMO_DATASET);
    const age = live && now ? now.getTime() - Date.parse(live.generatedAt) : Infinity;
    const current = live && age >= -300_000 && age < 3 * 3600_000
      ? liveReadings(DEMO_DATASET, live, "traffic-haze").filter(r => r.live)
      : [];
    return {
      now,
      dataset: DEMO_DATASET,
      readings: current.length ? current : sample,
      live: current.length ? live : null,
      verified: current.length > 0,
      journeyReadings: sample,
    };
  }, [live, now]);
  return <AirDataContext value={value}>{children}</AirDataContext>;
}

export function useAirData(): AirData {
  const ctx = use(AirDataContext);
  if (!ctx) throw new Error("useAirData must be used inside <AirDataProvider>");
  return ctx;
}
