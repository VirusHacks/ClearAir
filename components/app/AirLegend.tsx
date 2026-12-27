"use client";

import { CloudFog } from "lucide-react";
import { FOG_COLOR, SMOG_COLOR, SMOG_SPECK_COLOR, UNKNOWN_COLOR, aqiColor } from "@/lib/design/tokens";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { airView, usePlanStore } from "@/store/plan-store";

export function AirLegend() {
  const { MAP_TEXT, forecastSource, readingAge, viewBasis, routeWorst, smogValue, fogValue } = usePlanCopy();
  const answer = usePlanStore((s) => s.answer);
  const slider = usePlanStore((s) => s.slider);
  const view = airView(answer, slider);
  if (!answer || !view) return null;
  const age = answer.evidence.oldestReadingMin;
  const source = view.basis === "clean" ? MAP_TEXT.illustration
    : view.basis === "forecast" ? forecastSource(answer.test ? MAP_TEXT.forecast : MAP_TEXT.airSource, answer.air.forecastIssuedAt, answer.generatedAt)
    : age === null ? null : `${MAP_TEXT.stationSource} · ${readingAge(age)}`;
  const fogSource = forecastSource(answer.test ? MAP_TEXT.forecast : MAP_TEXT.fogSource, answer.fog.issuedAt, answer.generatedAt);
  return (
    <section aria-label={MAP_TEXT.legendTitle} className="aq-panel w-full max-w-[420px] p-3 text-[13px] leading-[18px] tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <strong>{viewBasis(view.basis, view.time, answer.generatedAt)}</strong>
        {answer.test && <span className="rounded-md bg-[var(--ink)] px-2 py-0.5 text-[11px] font-semibold text-[var(--panel-solid)]" title={answer.test.label}>{MAP_TEXT.test}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span aria-hidden className="h-1.5 w-5 shrink-0 rounded-full" style={{ background: view.worst ? aqiColor(view.worst.aqi) : UNKNOWN_COLOR }} />
        <span className="font-semibold">{MAP_TEXT.route} · {routeWorst(view.worst)}</span>
      </div>
      <div className="mt-2 grid grid-cols-[20px_1fr] items-start gap-x-2 gap-y-2 border-t border-[var(--line)] pt-2">
        <span aria-hidden className="mt-0.5 h-4 w-5 rounded" style={{ background: `radial-gradient(circle, ${SMOG_SPECK_COLOR} 1px, transparent 1.4px) 0 0 / 6px 6px, ${SMOG_COLOR}` }} />
        <div>
          <div className="flex justify-between gap-1"><strong>{MAP_TEXT.smog}</strong><span className="text-[11px]">{source}</span></div>
          <p className="text-[var(--ink-2)]">{smogValue(view.pm25, view.basis)}</p>
        </div>
        <CloudFog size={20} color={FOG_COLOR} aria-hidden />
        <div>
          <div className="flex justify-between gap-1"><strong>{MAP_TEXT.fog}</strong><span className="text-[11px]">{view.visibilityM !== null && fogSource}</span></div>
          <p className="text-[var(--ink-2)]">{fogValue(view.visibilityM)}</p>
        </div>
      </div>
    </section>
  );
}
