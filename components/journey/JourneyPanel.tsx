"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Camera, Pause, Play, RotateCcw, Wind } from "lucide-react";
import { getAqiCategory } from "@/lib/aqi";
import { useShallow } from "zustand/react/shallow";
import { AirSlider } from "@/components/app/AirSlider";
import { JOURNEY as J, MAP_TEXT, PHONE, fogValue, forecastSource, readingAge, routeWorst, viewBasis } from "@/lib/plan/copy";
import { AqiValue } from "@/components/ui/Aqi";
import { airView, usePlanStore } from "@/store/plan-store";
import { useJourney } from "@/store/journey";
import { DELHI_VIEW } from "@/components/world/geo/city";

export function JourneyPanel() {
  const j = useJourney(
    useShallow(({ progress, street, rail, sample, playing, view, speed, exit }) => ({
      street,
      rail,
      sample,
      playing,
      view,
      speed,
      exit,
      done: progress >= 1,
      tick: Math.round(progress * 1000),
    })),
  );
  const [air, setAir] = useState(false);
  const answer = usePlanStore((s) => s.answer)!;
  const slider = usePlanStore((s) => s.slider);
  const v = airView(answer, slider)!;
  const done = j.done;
  const aqi = j.sample < 0 ? v.worst?.aqi : v.samples[j.sample]?.aqi;
  const action = done ? J.replay : j.playing ? J.pause : J.play;
  const update = useJourney.setState;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useJourney.getState().exit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const age = answer.evidence.oldestReadingMin;
  const source =
    v.basis === "clean"
      ? MAP_TEXT.illustration
      : v.basis === "forecast"
        ? forecastSource(answer.test ? PHONE.test : MAP_TEXT.airSource, answer.air.forecastIssuedAt, answer.generatedAt)
        : age === null
          ? null
          : `${MAP_TEXT.stationSource} · ${readingAge(age)}`;
  return (
    <div className="ca-journey">
      <div className="ca-top">
        <div className="aq-panel flex items-center gap-2 p-1.5">
          <button className="ca-icon" aria-label={J.exit} onClick={j.exit}>
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-semibold tracking-tight">{j.street || J.road}</h1>
            <p className="truncate text-xs text-[var(--ink-2)]">{j.rail ? J.rail : J.estimate}</p>
          </div>
          {answer.test && <strong className="mr-2 text-xs">{PHONE.test}</strong>}
        </div>
        <div className="aq-panel mt-2 w-fit max-w-full px-3 py-2 text-xs leading-4">
          <div className="flex flex-wrap items-center gap-1.5 font-semibold">
            {aqi != null ? (
              <>
                {getAqiCategory(aqi)} · {PHONE.aq} <AqiValue aqi={aqi} />
              </>
            ) : (
              routeWorst(null)
            )}
            <span>{v.basis === "clean" ? MAP_TEXT.illustration : viewBasis(v.basis, v.time, answer.generatedAt)}</span>
          </div>
          {source && v.basis !== "clean" && (
            <p>
              {j.sample < 0 ? J.worst : J.sample} · {source}
            </p>
          )}
          <p>
            {fogValue(v.visibilityM)}
            {v.visibilityM !== null &&
              ` · ${forecastSource(answer.test ? PHONE.test : MAP_TEXT.fogSource, answer.fog.issuedAt, answer.generatedAt)}`}
          </p>
        </div>
      </div>
      <div className="ca-bottom">
        <p className="ml-auto mb-1 w-fit rounded bg-[var(--panel-solid)] px-1.5 text-[11px]">{DELHI_VIEW.attribution}</p>
        {air ? (
          <AirSlider />
        ) : (
          <div className="aq-panel flex gap-1 p-1" role="group" aria-label={J.view}>
            {(["street", "follow", "above"] as const).map((view) => (
              <button
                key={view}
                className="ca-link flex-1 rounded-xl aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--panel-solid)]"
                aria-pressed={j.view === view}
                onClick={() => update({ view })}
              >
                {J[view]}
              </button>
            ))}
          </div>
        )}
        <div className="aq-panel mt-2 flex items-center gap-1 p-1.5">
          <button
            aria-label={action}
            className="ca-icon bg-[var(--ink)] text-[var(--panel-solid)]"
            onClick={() => update(done ? { playing: true, progress: 0 } : { playing: !j.playing })}
          >
            {done ? <RotateCcw size={18} /> : j.playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <input
            type="range"
            aria-label={J.seek}
            className="mx-1 h-11 min-w-0 flex-1 accent-[var(--ink)]"
            min={0}
            max={1000}
            value={j.tick}
            onChange={(e) => update({ progress: Number(e.target.value) / 1000, playing: false })}
          />
          <select
            aria-label={J.speed}
            className="h-11 min-w-11 bg-transparent text-sm font-semibold"
            value={j.speed}
            onChange={(e) => update({ speed: Number(e.target.value) })}
          >
            {[1, 2, 4, 8, 16, 32].map((speed) => (
              <option value={speed} key={speed}>
                {speed}×
              </option>
            ))}
          </select>
          <button
            className="ca-link flex items-center gap-1 px-2"
            aria-label={air ? J.back : J.air}
            aria-pressed={air}
            onClick={() => setAir(!air)}
          >
            {air ? (
              <Camera size={19} />
            ) : (
              <>
                <Wind size={17} />
                {J.airLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
