"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { ArrowLeft, Camera, CloudFog, Eye, Navigation, Layers, Pause, Play, RotateCcw, Wind } from "lucide-react";
import { getAqiCategory } from "@/lib/aqi";
import { useShallow } from "zustand/react/shallow";
import { AirSlider } from "@/components/app/AirSlider";
import { JOURNEY as J, MAP_TEXT, PHONE, fogValue, forecastSource, readingAge, routeWorst, viewBasis } from "@/lib/plan/copy";
import { AqiValue } from "@/components/ui/Aqi";
import { airView, usePlanStore } from "@/store/plan-store";
import { useJourney } from "@/store/journey";
import { DELHI_VIEW } from "@/components/world/geo/city";

const RouteInset = lazy(() => import("./RouteInset"));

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
  const winter = useJourney((s) => s.winter);
  const track = useJourney((s) => s.track);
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
        <div className="jr-title flex items-center gap-2">
          <button className="ca-icon aq-panel" aria-label={J.exit} onClick={j.exit}>
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[21px] font-bold tracking-tight">{j.street || J.road}</h1>
            <p className="truncate text-xs text-[var(--ink-2)]">{j.rail ? J.rail : J.estimate}</p>
          </div>
          {answer.test && <strong className="jr-badge">{PHONE.test}</strong>}
        </div>
        <div className="aq-panel jr-air mt-3 w-fit max-w-full px-3 py-2 text-xs leading-4">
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
            {winter ? J.mistNote : fogValue(v.visibilityM)}
            {!winter &&
              v.visibilityM !== null &&
              ` · ${forecastSource(answer.test ? PHONE.test : MAP_TEXT.fogSource, answer.fog.issuedAt, answer.generatedAt)}`}
          </p>
        </div>
      </div>
      <div className="ca-bottom">
        <div className="jr-tools">
          {track && (
            <Suspense fallback={null}>
              <RouteInset track={track} tick={j.tick} />
            </Suspense>
          )}
          <div className="ml-auto flex flex-col items-end gap-2">
            <button className="aq-panel ca-link px-3" aria-pressed={winter} onClick={() => update({ winter: !winter })}>
              <CloudFog size={17} />
              {J.winter}
            </button>
            <p className="jr-credit">{DELHI_VIEW.attribution}</p>
          </div>
        </div>
        {air ? (
          <AirSlider />
        ) : (
          <div className="aq-panel jr-cameras flex gap-1 p-1" role="group" aria-label={J.view}>
            {(["street", "follow", "above"] as const).map((view) => (
              <button
                key={view}
                className="ca-link flex-1 rounded-xl aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--panel-solid)]"
                aria-pressed={j.view === view}
                onClick={() => update({ view })}
              >
                {view === "street" ? <Eye size={16} /> : view === "above" ? <Layers size={16} /> : <Navigation size={16} />}
                {J[view]}
              </button>
            ))}
          </div>
        )}
        <div className="aq-panel jr-player mt-1.5 flex items-center gap-1 p-1.5">
          <button
            aria-label={action}
            className="ca-icon jr-play"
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
            className="ca-link flex items-center gap-1 px-2 rounded-lg"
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
