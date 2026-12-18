import { createStore } from "zustand/vanilla";
import { LEAVE_LATER_HOURS, TRIP_MODES } from "../lib/plan/config";
import type { WhatIfAxis, WhatIfOption } from "../lib/plan/whatif";
import { applyChecked, expired, matches } from "./comparison";
import { fetchTrip, tripQuery, usePlanStore, type TripInput } from "./plan-store";

interface WhatIf {
  axis: WhatIfAxis | null;
  /** Row 0 is the current plan, never re-requested. */
  options: WhatIfOption[];
  selected: number | null;
  run(axis: WhatIfAxis): Promise<void>;
  /** Departure axis only: check one more time. */
  add(leaveAt: string): Promise<void>;
  select(index: number): void;
  cancel(): void;
  apply(): boolean;
}

/** Up to this many checks at once: enough to feel instant, gentle on the API's throttle. */
const CONCURRENCY = 3;

// Scoped to one open sheet. Nothing reaches the persisted plan until apply().
export function createWhatIf() {
  let controller: AbortController | null = null;
  let baseline: ReturnType<typeof usePlanStore.getState> | null = null;
  const idle = { axis: null, options: [], selected: null };

  return createStore<WhatIf>((set, get) => {
    const input = (o: WhatIfOption): TripInput => ({ ...baseline!.trip, mode: o.mode, leaveAt: o.leaveAt });
    const patch = (index: number, change: Partial<WhatIfOption>) =>
      set({ options: get().options.map((o, i) => (i === index ? { ...o, ...change } : o)) });

    async function check(indexes: number[], signal: AbortSignal) {
      const queue = [...indexes];
      const worker = async () => {
        for (let index = queue.shift(); index !== undefined; index = queue.shift()) {
          const option = input(get().options[index]);
          const query = tripQuery(option, baseline!.fixture);
          if (expired(option) || !query) {
            patch(index, { status: "expired" });
            continue;
          }
          try {
            const answer = await fetchTrip(query, signal);
            if (signal.aborted) return;
            if (usePlanStore.getState().answer !== baseline?.answer) return get().cancel();
            if (answer.trip.leaveAdjusted) patch(index, { status: "expired" });
            else if (!matches(option, answer)) patch(index, { status: "error" });
            else patch(index, { status: "ready", answer });
          } catch {
            if (signal.aborted) return;
            patch(index, { status: "error" });
          }
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    }

    return {
      ...idle,
      cancel() {
        controller?.abort();
        controller = null;
        baseline = null;
        set(idle);
      },
      async run(axis) {
        get().cancel();
        const base = usePlanStore.getState();
        if (!base.answer || base.status !== "ready") return;
        baseline = base;
        const { mode, leaveAt } = base.trip;
        const current: WhatIfOption = { mode, leaveAt, answer: base.answer, status: "ready" };
        const start = leaveAt ? Date.parse(leaveAt) : Date.now();
        // Whole minutes, so the departure reads cleanly and matches the response.
        const later = (h: number) => new Date(Math.round((start + h * 3600_000) / 60_000) * 60_000).toISOString();
        const others: WhatIfOption[] =
          axis === "mode"
            ? TRIP_MODES.filter((m) => m !== mode).map((m) => ({ mode: m, leaveAt, answer: null, status: "loading" }))
            : LEAVE_LATER_HOURS.map((h) => ({ mode, leaveAt: later(h), answer: null, status: "loading" }));
        set({ axis, options: [current, ...others], selected: null });
        const request = new AbortController();
        controller = request;
        await check(others.map((_, i) => i + 1), request.signal);
      },
      async add(leaveAt) {
        const { axis, options } = get();
        if (axis !== "time" || !baseline || !controller) return;
        const existing = options.findIndex((o) => o.leaveAt === leaveAt);
        if (existing >= 0) return set({ selected: existing });
        set({ options: [...options, { mode: baseline.trip.mode, leaveAt, answer: null, status: "loading" }], selected: options.length });
        await check([options.length], controller.signal);
      },
      select(index) {
        set({ selected: index });
      },
      apply() {
        const { selected, options } = get();
        if (selected == null || selected === 0) return false;
        const option = options[selected];
        if (!option || option.status !== "ready" || !option.answer || !baseline) return false;
        const result = applyChecked(input(option), option.answer, baseline);
        if (result === "expired") {
          patch(selected, { status: "expired", answer: null });
          return false;
        }
        get().cancel();
        return result === "applied";
      },
    };
  });
}
