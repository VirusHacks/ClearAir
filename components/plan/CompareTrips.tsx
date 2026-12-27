import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { ArrowRight, Check, CircleHelp, CircleSlash, Clock3, CloudFog, LoaderCircle, RefreshCw, Sparkles, TrainFront } from "lucide-react";
import { createWhatIf } from "@/store/whatif";
import { AqiValue } from "@/components/ui/Aqi";
import { nextDeparture } from "@/lib/plan/copy";
import { usePlanCopy, type PlanCopy } from "@/components/plan/usePlanCopy";
import { comparable, verdict, type WhatIfAxis, type WhatIfOption } from "@/lib/plan/whatif";
import type { TripAnswer } from "@/lib/plan/types";
import type { TripInput } from "@/store/plan-store";
import type { Controls } from "./TripControls";

function Details({ answer: a, trip, current }: { answer: TripAnswer; trip: TripInput; current?: boolean }) {
  const { forecastSource, PHONE, COMPARE: C, MODE_NAMES, leaveLabel, MAP_TEXT, aqiName, readingAge, TRUST, answerText } = usePlanCopy();
  const worst = a.air.worst;
  const source = (name: string, issued: string | null) => forecastSource(a.test ? PHONE.test : name, issued, a.generatedAt);
  const age = a.evidence.oldestReadingMin;
  return (
    <div className="ca-column">
      <div className="ca-choice">
        <span className="ca-note">{current ? C.current : C.option}</span>
        <strong>{MODE_NAMES[trip.mode]}</strong>
        <span>{leaveLabel(trip.leaveAt, a.generatedAt)}</span>
      </div>
      <dl>
        <div><dt>{C.total}</dt><dd>{C.minutes(a.trip.minutes)}</dd></div>
        <div><dt>{C.open}</dt><dd>{C.minutes(a.trip.openMinutes)}</dd></div>
        <div>
          <dt>{C.air} · {a.air.basis === "forecast" ? PHONE.forecast : MAP_TEXT.now}</dt>
          <dd>{worst ? <>{aqiName(worst.category)} <AqiValue aqi={worst.aqi} /></> : PHONE.unknown}</dd>
          {worst && (
            <small>
              {a.air.basis === "forecast"
                ? source(MAP_TEXT.airSource, a.air.forecastIssuedAt)
                : MAP_TEXT.stationSource + " · " + (age == null ? MAP_TEXT.unknownAge : readingAge(age))}
            </small>
          )}
        </div>
        <div>
          <dt>{C.fog}</dt>
          <dd>{a.fog.minVisibilityM == null ? C.noForecast : C.visibility(a.fog.minVisibilityM)}</dd>
          {a.fog.minVisibilityM !== null && <small>{source(MAP_TEXT.fogSource, a.fog.issuedAt)}</small>}
        </div>
        <div>
          <dt>{C.evidence}</dt>
          <dd><span className={`ca-trust ca-${a.evidence.level}`}>{TRUST[a.evidence.level]}</span></dd>
          <small>{answerText(a).evidence}</small>
        </div>
        <div><dt>{C.routing}</dt><small>{a.trip.route === "amazon-location" ? PHONE.routeService : PHONE.estimate} · {C.checked(a.generatedAt)}</small></div>
      </dl>
    </div>
  );
}

function label(axis: WhatIfAxis, o: WhatIfOption, now: string, copy: PlanCopy) {
  return axis === "mode" ? copy.MODE_NAMES[o.mode] : copy.leaveLabel(o.leaveAt, now);
}

function OptionRow({ axis, option: o, index, now, selected, best, onSelect }: {
  axis: WhatIfAxis; option: WhatIfOption; index: number; now: string; selected: boolean; best: boolean; onSelect: () => void;
}) {
  const { WHATIF: W, aqiName, PHONE, MAP_TEXT, TRUST, COMPARE: C, fogValue } = usePlanCopy();
  const copy = usePlanCopy();
  const a = o.answer;
  const reliable = comparable(a);
  return (
    <button role="radio" aria-checked={selected} className="ca-option" onClick={onSelect} disabled={o.status !== "ready"}>
      <span className="ca-option-head">
        <strong>{label(axis, o, now, copy)}</strong>
        {index === 0 && <span className="ca-tag">{W.current}</span>}
        {best && <span className="ca-tag ca-best"><Sparkles size={12} />{W.suggested}</span>}
        {selected && <Check size={17} className="ml-auto" />}
      </span>
      {o.status === "loading" ? (
        <span className="ca-option-air ca-note"><LoaderCircle size={15} className="motion-safe:animate-spin" />{W.checking}</span>
      ) : o.status !== "ready" || !a ? (
        <span className="ca-option-air ca-note">{o.status === "expired" ? W.expired : W.failed}</span>
      ) : (
        <>
          <span className="ca-option-air">
            {reliable ? (
              <>{aqiName(a.air.worst!.category)} <AqiValue aqi={a.air.worst!.aqi} /> <span className="ca-note">{a.air.basis === "forecast" ? PHONE.forecast : MAP_TEXT.now}</span></>
            ) : (
              <span className="ca-unknown">{W.unreliable}</span>
            )}
            <span className={`ca-trust ca-${a.evidence.level} ml-auto`}>{TRUST[a.evidence.level]}</span>
          </span>
          <span className="ca-option-meta">
            <b>{C.minutes(a.trip.openMinutes)}</b> {W.outdoors} · {C.minutes(a.trip.minutes)} {W.total}
          </span>
          <span className="ca-option-meta"><CloudFog size={14} />{a.fog.minVisibilityM == null ? W.noVisibility : fogValue(a.fog.minVisibilityM)}</span>
        </>
      )}
    </button>
  );
}

export function CompareTrips({ p, nav }: Controls) {
  const { COMPARE: C, PHONE, WHATIF: W, whatIfVerdictText } = usePlanCopy();
  const copy = usePlanCopy();
  const [store] = useState(createWhatIf);
  const w = useStore(store, (s) => s);
  const [axis, setAxis] = useState<WhatIfAxis>("mode");
  const [value, setValue] = useState("");
  // Start checking when the sheet opens; stop when it closes or the plan's answer changes.
  useEffect(() => {
    void store.getState().run(axis);
    return () => store.getState().cancel();
  }, [store, axis, p.answer]);
  // Judge only options checked for the axis on screen, never the previous axis's rows during a switch.
  const v = w.axis === axis ? verdict(axis, w.options) : ({ kind: "pending" } as const);
  const winner = v.kind === "better" ? v.index : null;
  const suggested = v.kind === "better" ? [v.index] : v.kind === "tie" ? v.indexes : [];
  useEffect(() => {
    if (winner != null && store.getState().selected == null) store.getState().select(winner);
  }, [winner, store]);
  if (!p.answer) return <p role="alert">{C.locked}</p>;
  const now = p.answer.generatedAt;
  const chosen = w.selected != null && w.selected > 0 ? w.options[w.selected] : null;
  const saved = suggested.length ? p.answer.trip.openMinutes - (w.options[suggested[0]].answer?.trip.openMinutes ?? 0) : 0;
  const names = suggested.map((i) => label(axis, w.options[i], now, copy)).join(C.or);
  const VerdictIcon = v.kind === "better" ? Sparkles : v.kind === "unreliable" ? CircleHelp : v.kind === "pending" ? LoaderCircle : CircleSlash;
  const retry = w.options.some((o) => o.status === "error");
  return (
    <div className="ca-compare">
      <div className="ca-itinerary">{p.from}<ArrowRight size={16} />{p.to}{p.answer.test && <span>{PHONE.test}</span>}</div>
      <div className="ca-toggle" role="group" aria-label={W.title}>
        {(["mode", "time"] as const).map((a) => (
          <button key={a} aria-pressed={axis === a} onClick={() => setAxis(a)}>
            {a === "time" ? <Clock3 size={16} /> : <TrainFront size={16} />}
            {a === "time" ? W.time : W.mode}
          </button>
        ))}
      </div>
      <p className="ca-note my-2">{axis === "time" ? W.timeHint : W.modeHint}</p>
      <p className="ca-verdict" role="status">
        <VerdictIcon size={18} className={v.kind === "pending" ? "motion-safe:animate-spin" : ""} />
        <span>{whatIfVerdictText(v, names, saved)}</span>
      </p>
      <div className="ca-optlist" role="radiogroup" aria-label={axis === "time" ? W.time : W.mode}>
        {w.axis === axis && w.options.map((o, i) => (
          <OptionRow key={`${o.mode}${o.leaveAt}`} axis={axis} option={o} index={i} now={now} selected={w.selected === i} best={suggested.includes(i)} onSelect={() => w.select(i)} />
        ))}
      </div>
      {axis === "time" && (
        <form className="ca-edit-options mt-2" onSubmit={(e) => { e.preventDefault(); if (value) void w.add(nextDeparture(value, new Date())); }}>
          <input required type="time" aria-label={W.other} value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="ca-chip" disabled={!value}>{W.add}</button>
        </form>
      )}
      {retry && (
        <button className="ca-link mt-2" onClick={() => void w.run(axis)}><RefreshCw size={15} />{W.retry}</button>
      )}
      {chosen?.answer && (
        <div className="ca-columns">
          <Details current answer={p.answer} trip={p.trip} />
          <Details answer={chosen.answer} trip={{ ...p.trip, mode: chosen.mode, leaveAt: chosen.leaveAt }} />
        </div>
      )}
      <p className="ca-note mt-3">{W.basis}</p>
      <div className="ca-confirm">
        <button className="ca-chip" onClick={() => { w.cancel(); nav.back(); }}>{PHONE.cancel}</button>
        <button className="ca-primary" id="ca-apply" disabled={!chosen || chosen.status !== "ready"} onClick={() => { if (w.apply()) nav.back(); }}>
          {W.apply}<Check size={17} />
        </button>
      </div>
    </div>
  );
}
