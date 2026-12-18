"use client";

import { useEffect, useRef, useState } from "react";
import { WatchPairing } from "./WatchPairing";
import { Watch, Play, ArrowLeft, ArrowRight, ArrowUpRight, Bike, BriefcaseBusiness, BusFront, Car, ChartNoAxesCombined, Check, ChevronDown, Clock3, CloudOff, Footprints, GraduationCap, LocateFixed, MapPin, MapPinned, Plus, TrainFront, Wind, X } from "lucide-react";
import { JourneyPanel } from "@/components/journey/JourneyPanel";
import { useJourney } from "@/store/journey";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { AirLegend } from "@/components/app/AirLegend";
import { AirSlider } from "@/components/app/AirSlider";
import { Popover } from "@/components/ui/Popover";
import { WATCH, JOURNEY, MAP_TEXT, MODE_NAMES, PHONE, leaveLabel, nextDeparture } from "@/lib/plan/copy";
import { TRIP_MODES } from "@/lib/plan/config";
import { DELHI_VIEW } from "@/components/world/geo/city";
import { AnswerCard, WhyContent } from "./AnswerCard";
import { Sheet } from "./Sheet";
import { landmarks, pinName, placeKeys, same, updateTrip, usePlanner, type End } from "./usePlanner";

const modes = { metro: TrainFront, car: Car, walk: Footprints, bus: BusFront, auto: Car, twowheeler: Bike };
type Panel = End | "watch" | "mode" | "time" | "why";

export function Planner({ unavailable }: { unavailable: boolean }) {
  const p = usePlanner();
  const journey = useJourney((s) => s.status);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bottom.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      useDelhiMapStore.setState({ bottomInset: Math.ceil(window.innerHeight - el.getBoundingClientRect().top) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [p.compare, journey]);
  const { answer, trip, places, status, picking } = p;
  useEffect(() => () => {
    const preview = useJourney.getState();
    if (preview.status !== "idle") preview.exit();
  }, [answer, unavailable]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saving, setSaving] = useState<"school" | "office" | null>(null);
  const close = () => { setPanel(null); setSaving(null); };
  const Mode = modes[trip.mode];
  const from = trip.gps && trip.from ? PHONE.gps : trip.from ? pinName(trip.from) : PHONE.from;
  const to = trip.purpose === "school" ? PHONE.school : same(places.office, trip.to) ? PHONE.office : trip.to ? pinName(trip.to) : PHONE.to;
  const end = picking ?? (!trip.from ? "from" : "to");
  const title = { watch: WATCH.connect, from: PHONE.from, to: PHONE.to, mode: PHONE.mode, time: PHONE.time, why: PHONE.details };
  const prompt = p.notice || (p.locating ? PHONE.locating : unavailable ? PHONE.fallback : end === "from" ? PHONE.chooseFrom : PHONE.chooseTo);
  const failed = status === "error";
  const loading = status === "loading";
  const savedPlaces = placeKeys.map((place) => {
    const Icon = place === "office" ? BriefcaseBusiness : GraduationCap;
    const saved = places[place];
    const save = place === "office" ? PHONE.saveOffice : PHONE.saveSchool;
    return (
      <button key={place} className="ca-chip" onClick={() => {
        if (saved) p.choose("to", saved, place);
        else if (trip.to) p.save(place);
        else { setSaving(place); setPanel("to"); }
      }}>
        <Icon size={16} />{!saved && trip.to ? save : PHONE[place]}{!saved && <Plus size={14} />}
      </button>
    );
  });

  if (journey === "ready" && answer && !unavailable) return <JourneyPanel />;
  if (p.compare && answer) return (
    <>
      <div className="ca-top">
        <button className="ca-chip aq-panel mb-2" onClick={p.toggleCompare}><ArrowLeft size={17} />{PHONE.back}</button>
        <AirLegend />
      </div>
      <div ref={bottom} className="ca-bottom"><AirSlider /><Credit /></div>
    </>
  );

  return (
    <>
      <header className="ca-top">
        <div className="aq-panel overflow-hidden px-3">
          <div className="flex min-h-12 items-center justify-between gap-2 border-b border-[var(--line)]">
            <div className="flex items-center gap-1.5"><Wind size={23} strokeWidth={2.3} /><span className="text-xl font-bold tracking-[-0.06em]">{PHONE.brand}</span></div>
            <span className="ca-note">{answer?.test ? PHONE.test : PHONE.city}</span>
            {answer && <button onClick={p.toggleCompare} className="ca-link"><ChartNoAxesCombined size={16} />{PHONE.compare}</button>}
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
            <button aria-label={`${from} · ${PHONE.changeFrom}`} className="ca-place" onClick={() => setPanel("from")}>
              <LocateFixed size={17} /><span className="truncate">{from}</span>
            </button>
            <ArrowRight size={16} />
            <button aria-label={`${to} · ${PHONE.changeTo}`} className="ca-place" onClick={() => setPanel("to")}>
              <MapPin size={17} /><span className="truncate">{to}</span>
            </button>
          </div>
        </div>
        {trip.to && !picking && <div className="mt-2 flex justify-center gap-2">{savedPlaces}
          {answer && <button className="ca-icon aq-panel" aria-label={WATCH.connect} title={WATCH.connect} onClick={()=>setPanel("watch")}><Watch size={18}/></button>}
        </div>}
      </header>
      <div ref={bottom} className="ca-bottom">
        <Credit />
        <section aria-label={PHONE.trip} className="aq-panel ca-card">
          {picking || !trip.from || !trip.to ? (
            <div aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[22px] font-semibold tracking-tight">{end === "from" ? PHONE.origin : PHONE.destination}</h1>
                {picking && <button className="ca-icon" aria-label={PHONE.cancel} onClick={() => p.setPicking(null)}><X size={18} /></button>}
              </div>
              <p className="mt-1 text-sm text-[var(--ink-2)]">{prompt}</p>
              <button onClick={() => setPanel(end)} className="ca-primary mt-3"><MapPinned size={17} />{PHONE.choose}<ArrowUpRight size={16} /></button>
              {!picking && !trip.to && trip.from && <div className="mt-2 flex gap-2">{savedPlaces}</div>}
            </div>
          ) : loading || status === "idle" ? (
            <h1 role="status" className="ca-detail py-2"><Wind className="motion-safe:animate-pulse" />{MAP_TEXT.loading}</h1>
          ) : failed ? (
            <div role="alert"><h1 className="ca-detail"><CloudOff />{PHONE.offline}</h1><button onClick={() => void p.load()} className="ca-link">{PHONE.retry}</button></div>
          ) : answer ? (
            <>
              <AnswerCard answer={answer} why={() => setPanel("why")} />
              {!unavailable && <>
                <button className="ca-primary mt-2" disabled={journey === "loading"} onClick={() => void useJourney.getState().start(answer)}>
                  <Play size={16} fill="currentColor" />{journey === "loading" ? JOURNEY.loading : JOURNEY.preview}
                </button>
                {journey === "error" && <p role="status" className="ca-note mt-2">{JOURNEY.error}</p>}
              </>}
              {answer.evidence.level === "unavailable" && <button className="ca-link" onClick={() => void p.load()}>{PHONE.retry}</button>}
            </>
          ) : null}
          {p.notice && trip.from && trip.to && !picking && <p role="status" className="ca-note">{p.notice}</p>}
          <div className="mt-3 flex items-center gap-2 border-t border-[var(--line)] pt-3">
            <button className="ca-chip flex-1" onClick={() => setPanel("mode")}><Mode size={17} />{MODE_NAMES[trip.mode]}<ChevronDown size={15} /></button>
            <button className="ca-chip flex-1" onClick={() => setPanel("time")}><Clock3 size={16} />{leaveLabel(trip.leaveAt, answer?.generatedAt ?? "")}<ChevronDown size={15} /></button>
          </div>
        </section>
      </div>
      {panel && <Sheet title={saving ? saving === "office" ? PHONE.saveOffice : PHONE.saveSchool : title[panel]} close={close}>
        {panel === "watch" && answer && <WatchPairing trip={trip} fixture={answer.test?.fixture} choose={()=>setPanel("from")} />}
        {panel === "why" && answer && <WhyContent answer={answer} />}
        {panel === "mode" && <div className="grid grid-cols-2 gap-2">
          {TRIP_MODES.map((mode) => {
            const Icon = modes[mode];
            return <button key={mode} aria-pressed={trip.mode === mode} className="ca-chip" onClick={() => { close(); updateTrip({ mode }); }}>
              <Icon size={18} />{MODE_NAMES[mode]}{mode === trip.mode && <Check size={16} />}
            </button>;
          })}
        </div>}
        {panel === "time" && <form onSubmit={(e) => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("time"));
          updateTrip({ leaveAt: nextDeparture(value, new Date()) }); close();
        }}>
          <label className="ca-note">{PHONE.india}
            <input name="time" required type="time" className="my-3 block min-h-12 w-full rounded-xl border border-[var(--line-strong)] px-4 text-lg"
              defaultValue={trip.leaveAt ? new Date(Date.parse(trip.leaveAt) + 19800000).toISOString().slice(11, 16) : "08:00"} />
          </label>
          <div className="flex gap-2"><button className="ca-chip flex-1" type="button" onClick={() => { close(); updateTrip({ leaveAt: null }); }}>{PHONE.now}</button><button className="ca-primary flex-1">{PHONE.set}</button></div>
        </form>}
        {(panel === "from" || panel === "to") && <>
          {panel === "from" && <button className="ca-row" onClick={() => { close(); p.useGPS(); }}><LocateFixed size={18} />{PHONE.locate}</button>}
          {!unavailable && !saving && <button className="ca-row" onClick={() => { p.setPicking(panel); close(); }}><MapPinned size={18} />{PHONE.pick}</button>}
          {panel === "to" && trip.to && <div className="my-2 flex items-center gap-2">
            <Popover label={PHONE.saveAs} className="ca-chip" trigger={<><Plus size={16} />{PHONE.saveAs}</>}>
              {(dismiss) => placeKeys.map((place) => <button className="ca-row" key={place} onClick={() => { dismiss(); p.save(place); close(); }}>{places[place] ? PHONE.change : PHONE.saveAs} · {PHONE[place]}</button>)}
            </Popover>
          </div>}
          {placeKeys.map((place) => places[place] && <button key={place} className="ca-row" onClick={() => { p.choose(panel, places[place]!, place); close(); }}><MapPin size={16} />{PHONE[place]}</button>)}
          {landmarks.map(({ point, name }) => <button key={name} className="ca-row" onClick={() => { p.choose(panel, point, saving ?? undefined); if (saving) p.save(saving); close(); }}><MapPin size={16} />{name}</button>)}
        </>}
      </Sheet>}
    </>
  );
}

function Credit() {
  return <p className="ml-auto my-1 w-fit rounded-md bg-[var(--panel-solid)] px-1.5 py-0.5 text-[11px] text-[var(--ink-2)]">{DELHI_VIEW.attribution}</p>;
}
