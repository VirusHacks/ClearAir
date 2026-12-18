import { create } from "zustand";
import type { Track } from "@/lib/journey/path";
import type { AirLayer } from "@/lib/journey/winter";
import type { TripAnswer } from "@/lib/plan/types";
import { departureSlider, usePlanStore } from "./plan-store";

type CameraMode = "street" | "follow" | "above";
interface Journey {
  track: Track | null;
  playing: boolean;
  speed: number;
  view: CameraMode;
  progress: number;
  street: string;
  rail: boolean;
  winter: boolean;
  /** Kept across previews: a person's choice of how to see the air. */
  layer: AirLayer;
  sample: number;
  status: "idle" | "loading" | "error" | "ready";
  start(answer: TripAnswer): Promise<void>;
  exit(): void;
}

let request = 0;
export const useJourney = create<Journey>((set) => ({
  track: null,
  playing: false,
  speed: 4,
  view: "street",
  progress: 0,
  street: "",
  rail: false,
  winter: false,
  layer: "particles",
  sample: -1,
  status: "idle",
  async start(answer) {
    const id = ++request;
    set({ status: "loading" });
    try {
      const { previewRoute } = await import("@/lib/journey/route");
      const track = await previewRoute(answer);
      if (id !== request) return;
      if (answer !== usePlanStore.getState().answer) return set({ status: "idle" });
      if (!track || track.length < 0.5) return set({ status: "error" });
      set({
        track,
        status: "ready",
        progress: 0,
        street: "",
        rail: false,
        winter: false,
        sample: -1,
        view: "street",
        speed: 4,
        playing: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    } catch {
      if (id === request) set({ status: "error" });
    }
  },
  exit() {
    request++;
    const plan = usePlanStore.getState();
    plan.setSlider(departureSlider(plan.answer));
    set({ track: null, status: "idle", playing: false, progress: 0 });
  },
}));
