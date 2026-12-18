"use client";

/**
 * What the ClearAir layers (Smog, Fog, Trip) read: the trip answer and the
 * slider position from store/plan-store.ts, turned into what to draw. The
 * scene only reads the plan store, never writes it.
 */
import { useEffect, useMemo, useState } from "react";
import { airView, usePlanStore, type AirView } from "@/store/plan-store";
import type { TripAnswer } from "@/lib/plan/types";

export function useAnswer(): TripAnswer | null {
  return usePlanStore((s) => s.answer);
}

/** The air to draw for the current slider position, or null before there is an answer. */
export function useAirView(): AirView | null {
  const answer = usePlanStore((s) => s.answer);
  const slider = usePlanStore((s) => s.slider);
  return useMemo(() => airView(answer, slider), [answer, slider]);
}

/** prefers-reduced-motion, kept up to date. */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/** True while the page is visible (animation stops in a hidden tab). */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}
