import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Place } from "@/store/plan-store";
import type { End } from "./usePlanner";

/** "home" is the Trip task, "explore" is Map and "me" is Settings; the ids stay for old history entries. */
export type Tab = "start" | "shelter" | "home" | "explore" | "trips" | "me";
export type Panel = End | "mode" | "time" | "watch" | "why" | "remove" | "edit" | "manage" | "compare" | "share" | "warm" | "help" | "contacts" | "streets";
export type Screen = {
  tab: Tab;
  panel?: Panel;
  pick?: End;
  /** The page owns the uncommitted route while choosing a point on the map. */
  inlinePick?: boolean;
  saving?: Place;
  view?: "compare" | "journey";
  /** Explore's 3D map, opened from the all-Delhi overview. */
  map3d?: boolean;
  /** District selected in the 2D overview, separate from the open 3D scene. */
  overview?: string;
  district?: string;
  placeId?: string;
  /** A point to open the district scene at, such as a trip's destination. */
  at?: { lat: number; lon: number };
  hour?: number;
  scenario?: "later" | "clean";
  trigger?: string;
};
const home: Screen = { tab: "home" };
const start: Screen = { tab: "start" };

// History contains only view choices. Back never restores an older trip or GPS fix.
export function useNavigation(onLeave: () => void) {
  const [screen, setScreen] = useState<Screen>(start);
  const current = useRef(start);
  const leave = useEffectEvent(onLeave);
  useEffect(() => {
    // A reload keeps the entry's old view. The app restarts at Start, so the entry must say so,
    // or Back from the next sheet would reopen a sheet that is no longer showing.
    if (window.history.state?.clearair) window.history.replaceState({ clearair: start }, "");
    const pop = (e: PopStateEvent) => {
      const previous = current.current;
      leave();
      current.current = e.state?.clearair ?? start;
      setScreen(current.current);
      requestAnimationFrame(() => {
        const target = previous.trigger && document.getElementById(previous.trigger);
        if (target) {
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "nearest" });
        } else document.getElementById("ca-content")?.focus({ preventScroll: true });
      });
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  function go(next: Screen, replace = false) {
    onLeave();
    const trigger = replace ? current.current.trigger : document.activeElement?.id;
    const state = { ...next, trigger };
    if (replace) window.history.replaceState({ clearair: state }, "");
    else window.history.pushState({ clearair: state }, "");
    current.current = state;
    setScreen(state);
  }

  function back() {
    window.history.back();
  }
  function open(panel: Panel, saving?: Place) {
    const active=current.current;
    go({ tab: active.tab, overview: active.overview, district: active.district, placeId: active.placeId, at: active.at, panel, saving }, !!(active.panel || active.pick));
  }
  function finish() {
    const screen = current.current;
    if (screen.tab === "home" && (screen.panel || screen.pick)) back();
    else if (screen.tab !== "home" || screen.panel) go(home, !!(screen.panel || screen.pick));
  }
  return { screen, go, open, back, finish };
}
export type Navigation = ReturnType<typeof useNavigation>;
