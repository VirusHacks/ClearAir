"use client";

import { Clock3, Sun } from "lucide-react";
import { isTomorrow } from "@/lib/plan/copy";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { usePlanStore } from "@/store/plan-store";

export function AirSlider() {
  const { sliderValue, MAP_TEXT } = usePlanCopy();
  const answer = usePlanStore((s) => s.answer);
  const slider = usePlanStore((s) => s.slider);
  const setSlider = usePlanStore((s) => s.setSlider);
  if (!answer?.timeline.length) return null;
  const now = answer.timeline[0];
  const last = answer.timeline.at(-1)!;
  const later = slider.kind === "later";
  const max = later ? answer.timeline.length - 1 : 1;
  const index = Math.min(max, slider.index);
  const label = sliderValue(slider.kind, index, answer.timeline[later ? index : 0].time, now.time);
  const laterLabel = isTomorrow(last.time, now.time) ? MAP_TEXT.laterOvernight : MAP_TEXT.later;
  const disabled = !now.worst || now.pm25 === null;
  return (
    <section aria-label={MAP_TEXT.compareLabel} className="aq-panel pointer-events-auto w-full max-w-[420px] p-2.5">
      <div role="group" aria-label={MAP_TEXT.compareLabel} className="grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--hover)] p-1">
        {(["later", "clean"] as const).map((kind) => {
          const Icon = kind === "later" ? Clock3 : Sun;
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={slider.kind === kind}
              disabled={kind === "clean" && disabled}
              onClick={() => setSlider({ kind, index: 0 })}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg text-[13px] font-semibold text-[var(--ink-2)] aria-pressed:bg-[var(--panel-solid)] aria-pressed:text-[var(--ink)] aria-pressed:shadow-sm disabled:opacity-60"
            >
              <Icon size={16} aria-hidden />
              {kind === "later" ? laterLabel : disabled ? MAP_TEXT.noComparison : MAP_TEXT.clean}
            </button>
          );
        })}
      </div>
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={index}
        aria-label={MAP_TEXT.compareLabel}
        aria-valuetext={label}
        onChange={(e) => setSlider({ kind: slider.kind, index: Number(e.target.value) })}
        className="block h-11 w-full cursor-pointer accent-[var(--ink)]"
      />
      <div className="flex items-center justify-between gap-1 px-1 text-xs text-[var(--ink-2)] tabular-nums">
        <span className={index === 0 ? "font-semibold" : ""}>{later ? MAP_TEXT.now : MAP_TEXT.today}</span>
        {index > 0 && index < max && <output className="font-semibold text-[var(--ink)]">{label}</output>}
        <span className={index === max ? "font-semibold" : ""}>{later ? sliderValue("later", max, last.time, now.time) : MAP_TEXT.cleanValue}</span>
      </div>
    </section>
  );
}
