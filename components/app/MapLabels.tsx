"use client";

import { useEffect, useRef, useState } from "react";
import { getAqiCategory } from "@/lib/aqi";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { usePlanStore } from "@/store/plan-store";
import { labelBus } from "../world/geo/labels";

/** The camera publishes positions only when the canvas draws. No separate animation loop. */
export function MapLabels() {
  const { MAP_TEXT, stationPinText, readingAge, aqiName } = usePlanCopy();
  const root = useRef<HTMLDivElement>(null);
  const answer = usePlanStore((s) => s.answer);
  const illustration = usePlanStore((s) => s.slider.kind === "clean" && s.slider.index === 1);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const labels = Array.from(root.current!.children) as HTMLElement[];
    const project = () => {
      for (const child of labels) {
        const point = labelBus.screen.get(child.dataset.key!);
        if (!point?.visible) {
          child.style.display = "none";
          continue;
        }
        child.style.display = "";
        const transform = `translate(${point.x}px, ${point.y}px) translateX(-50%)`;
        if (child.style.transform !== transform) child.style.transform = transform;
      }
    };
    labelBus.listeners.add(project);
    project();
    return () => { labelBus.listeners.delete(project); };
  }, [answer, illustration]);

  const pin = "absolute left-0 top-0 rounded-md px-2 py-1 text-xs font-semibold shadow-sm";
  return (
    <div ref={root} className="absolute inset-0">
      {answer && (
        <>
          <span data-key="pin:from" className={`${pin} bg-[var(--panel-solid)] text-[var(--ink)]`} style={{ display: "none" }}>{MAP_TEXT.from}</span>
          <span data-key="pin:to" className={`${pin} bg-[var(--ink)] text-[var(--panel-solid)]`} style={{ display: "none" }}>{MAP_TEXT.to}</span>
          {!illustration && answer.stations.map((s) => {
            const name = s.name.replace(/, (New )?Delhi.*$/, "");
            const category = aqiName(getAqiCategory(s.aqi));
            const reading = stationPinText(s.aqi, category, s.ageMin);
            const label = selected === s.id ? `${category} ${s.aqi}` : name;
            return (
              <button
                type="button"
                key={s.id}
                data-key={`station:${s.id}`}
                aria-label={`${label} ${readingAge(s.ageMin)} · ${s.name} · ${reading}`}
                aria-pressed={selected === s.id}
                onClick={() => setSelected(selected === s.id ? null : s.id)}
                className="pointer-events-auto absolute left-0 top-0 h-11 w-[120px] rounded-lg bg-[var(--panel)] px-2 text-xs leading-4 text-[var(--ink)] shadow-sm"
                style={{ display: "none" }}
              >
                <span className="block truncate font-semibold">{label}</span>
                <span className="block text-[var(--ink-2)]">{readingAge(s.ageMin)}</span>
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
