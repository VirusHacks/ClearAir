"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "./planner.css";
import "./trips.css";
import "./winter/winter.css";
import "./tasks.css";
import { ArrowLeft, Play, BedDouble, ChevronRight, Compass, House, LocateFixed, MapPinned, Route, Settings, X } from "lucide-react";
import { JourneyPanel } from "@/components/journey/JourneyPanel";
import { useJourney } from "@/store/journey";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { departureSlider, usePlanStore } from "@/store/plan-store";
import { AirLegend } from "@/components/app/AirLegend";
import { AirSlider } from "@/components/app/AirSlider";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { DELHI_VIEW, delhiPackView } from "@/components/world/geo/city";
import { PACKS } from "@/lib/cities/district-packs";
import { DISTRICTS } from "@/lib/cold/districts";
import { winterCopy } from "@/lib/cold/copy";
import { useWinter } from "@/store/winter";
import { Home, Me } from "./Home";
import { Ask } from "./Ask";
import { Brand, Start } from "./Start";
import { Shelter } from "./winter/Shelter";
import { CityOverview } from "./winter/CityOverview";
import { useGeoPack } from "@/store/geo-pack";
import { Endpoints, PlaceList, TripSheet, selectPoint, type Controls } from "./TripControls";
import { useNavigation } from "./useNavigation";
import { useMapPicker, usePlanner } from "./usePlanner";

// A consistent way home, even from Settings and the district scene.
const tabs = { shelter: BedDouble, home: Route, explore: Compass, me: Settings } as const;

const HOURLY = { en: "Hourly forecast unavailable.", hi: "घंटेवार पूर्वानुमान उपलब्ध नहीं।" };
const FOLLOW = { en: "Follow route", hi: "रास्ते पर चलें" };

function Credit() {
  return <p className="ca-credit">{DELHI_VIEW.attribution}</p>;
}

/** A district's 3D pack, opened from the overview: its streets, and the way back. */
function DistrictExplore({ nav, packId }: Pick<Controls, "nav"> & { packId: string }) {
  const { HOME } = usePlanCopy();
  const lang = useWinter((s) => s.lang);
  const t = winterCopy(lang);
  const ready = useDelhiMapStore((s) => s.assets.ready);
  const district = DISTRICTS.find((d) => d.id === packId);
  const pack = PACKS.find((p) => p.id === packId)!;
  useEffect(() => {
    useDelhiMapStore.setState({ framePilot: false });
  }, []);
  return (
    <>
      <div className="ca-top">
        <div className="ca-surface ca-explore" lang={lang === "hi" ? "hi" : "en"}>
          <div className="flex items-center justify-between">
            <h1>{district ? t.districtName(district) : packId}</h1>
            <button className="ca-link" onClick={() => useDelhiMapStore.getState().flyTo(delhiPackView(pack).home)}>
              <LocateFixed size={17} />
              {HOME.recenter}
            </button>
          </div>
          <p className="ca-note">{t.city.packNote}</p>
          {!ready && <p role="status" className="ca-note">{HOME.loadingMap}</p>}
        </div>
      </div>
      <div className="ca-bottom">
        <Credit />
        <div className="ca-surface ca-explore flex gap-2">
          <button className="ca-chip flex-1" onClick={nav.back}><ArrowLeft size={17} />{t.city.back}</button>
          <button className="ca-primary flex-1" onClick={() => { void useWinter.getState().loadDistrict(packId); nav.open("warm"); }}>{t.city.warmHere}</button>
        </div>
      </div>
    </>
  );
}

function Explore({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const { PHONE, HOME, PLACES } = usePlanCopy();
  const { pick, panel } = nav.screen;
  const {outside,setOutside}=p;
  const end = pick ?? (p.trip.from ? "to" : "from");
  const complete = !!p.trip.from && !!p.trip.to;
  const returnToList = () => nav.screen.inlinePick ? nav.back() : nav.open(end, nav.screen.saving);
  const ready = useDelhiMapStore((s) => s.assets.ready);
  useEffect(()=>{
    useDelhiMapStore.setState({framePilot: !!pick || !p.answer});
    return ()=>useDelhiMapStore.setState({framePilot:false});
  },[pick,p.answer]);
  useMapPicker(!panel && !pick && !unavailable, (point) => {
    if (!point) return setOutside(true);
    selectPoint({ p, nav }, end, point);
  });
  const stations = p.answer && (
    <button id="ca-stations" className="ca-link" onClick={() => nav.open("why")}>
      {p.answer.test && PHONE.test + " · "}
      {PHONE.stations}
      <ChevronRight size={16} />
    </button>
  );
  if (unavailable)
    return (
      <div className="ca-scroll">
        <div className="ca-page">
          <h1>{PHONE.city}</h1>
          <section className="ca-surface">
            <p role="status" className="ca-note">
              {PHONE.noMap}
            </p>
            <Endpoints p={p} nav={nav} />
            {stations}
            {pick ? (
              <button className="ca-chip mt-2" onClick={nav.back}>
                {PHONE.cancel}
              </button>
            ) : (
              complete && (
                <button className="ca-primary mt-2" onClick={nav.finish}>
                  {PHONE.back}
                </button>
              )
            )}
          </section>
          <section className="ca-surface mt-4">
            <h2>{PHONE[end]}</h2>
            {!pick && !panel && <PlaceList p={p} nav={nav} end={end} />}
          </section>
        </div>
      </div>
    );
  function recenter() {
    const map = useDelhiMapStore.getState();
    map.flyTo(map.cameraRequest?.view ?? DELHI_VIEW.home);
    setOutside(false);
  }
  return (
    <>
      <div className="ca-top">
        <div className="ca-surface ca-explore">
          <div className="flex items-center justify-between">
            <h1>{PHONE.city}</h1>
            <button className="ca-link" onClick={recenter}>
              <LocateFixed size={17} />
              {HOME.recenter}
            </button>
          </div>
          <p className="ca-note">{PLACES.outline}</p>
          {stations}
          {!ready && (
            <p role="status" className="ca-note">
              {HOME.loadingMap}
            </p>
          )}
        </div>
      </div>
      <div className="ca-bottom">
        <Credit />
        <div className="ca-surface ca-explore">
          {pick ? (
            <div className="flex items-center justify-between">
              <h2>{PHONE[pick]}</h2>
              <button className="ca-icon" onClick={returnToList} aria-label={PHONE.cancel}>
                <X size={18} />
              </button>
            </div>
          ) : (
            <Endpoints p={p} nav={nav} />
          )}
          <p role="status" className="ca-note my-2">
            {outside ? PHONE.outside : end === "from" ? PHONE.chooseFrom : PHONE.chooseTo}
          </p>
          <div className="flex flex-wrap gap-2">
            <button id="ca-list" className="ca-chip flex-1" onClick={returnToList}>
              <MapPinned size={17} />
              {HOME.list}
            </button>
            {complete && !pick && (
              <button className="ca-primary flex-1" onClick={nav.finish}>
                {PHONE.back}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function Overlay({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const { JOURNEY, PHONE, HOME } = usePlanCopy();
  const { view, hour, scenario } = nav.screen;
  const { answer } = p;
  const lang = useWinter((s) => s.lang);
  const journey = useJourney((s) => s.status);
  useEffect(() => {
    if (!answer) return;
    const plan = usePlanStore.getState();
    plan.setSlider(hour === undefined ? departureSlider(answer) : { kind: scenario ?? "later", index: hour });
    if (view === "compare") {
      return () => plan.setSlider(departureSlider(plan.answer));
    }
    if (unavailable) return;
    void useJourney.getState().start(answer);
    return () => useJourney.getState().exit();
  }, [answer, view, hour, scenario, unavailable]);
  function enterJourney() {
    const {kind: scenario, index: hour} = usePlanStore.getState().slider;
    // Record the chosen forecast on both history entries so Back restores the map.
    nav.go({tab:"home",view:"compare",hour,scenario},true);
    nav.go({tab:"home",view:"journey",hour,scenario});
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") nav.back();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [nav]);
  if (view === "journey" && journey === "ready" && answer && !unavailable) return <JourneyPanel exit={nav.back} />;
  return (
    <>
      <div className="ca-top">
        <button id="ca-back" className="ca-chip mb-2" onClick={nav.back}>
          <ArrowLeft size={17} />
          {view === "journey" ? JOURNEY.back : PHONE.back}
        </button>
        {answer && view === "compare" ? (
          <AirLegend />
        ) : (
          <p role="status" className="ca-surface">
            {!answer
              ? p.status === "offline"
                ? HOME.offline
                : PHONE.offline
              : unavailable
                ? PHONE.noMap
                : journey === "error"
                  ? JOURNEY.error
                  : JOURNEY.loading}
          </p>
        )}
      </div>
      <div className="ca-bottom">
        {answer && view === "compare" && (
          <>
            {unavailable && <p className="ca-surface mb-2">{PHONE.noMap}</p>}
            {answer.timeline.length ? <AirSlider /> : <p className="ca-surface p-3" role="status">{HOURLY[lang]}</p>}
            {!unavailable && <button id="ca-view-3d" className="ca-primary mt-2 w-full" onClick={enterJourney}>
              <Play size={17} aria-hidden /> {FOLLOW[lang]}
            </button>}
          </>
        )}
        <Credit />
      </div>
    </>
  );
}

export function Planner({ unavailable, children }: { unavailable: boolean; children: ReactNode }) {
  const { HOME } = usePlanCopy();
  const p = usePlanner();
  const nav = useNavigation(p.cancelLocation);
  const { tab, view, pick } = nav.screen;
  const onMap = (tab === "explore" && !!nav.screen.map3d) || !!pick || !!view;
  const packId = useGeoPack((s) => s.pack);
  // Trips live in the central pilot: its pack is the one shown when picking, comparing or previewing.
  useEffect(() => {
    if (pick || view) useGeoPack.getState().setPack("central");
  }, [pick, view]);
  const [removed, setRemoved] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const journey = useJourney((s) => s.status);
  useEffect(() => {
    const bottom = root.current?.querySelector(".ca-bottom");
    if (!bottom) return;
    const observer = new ResizeObserver(() => {
      useDelhiMapStore.setState({ bottomInset: Math.ceil(window.innerHeight - bottom.getBoundingClientRect().top) });
    });
    observer.observe(bottom);
    return () => observer.disconnect();
  }, [tab, view, pick, journey]);
  useEffect(() => {
    if (view || pick) root.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [view, pick, journey]);
  useEffect(() => {
    if (tab === "home" && p.status === "loading") root.current?.querySelector(".ca-scroll")?.scrollTo(0, 0);
  }, [p.status, tab]);
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || !p.initialTab) return;
    entered.current = true;
    if (nav.screen.tab === "start" && !nav.screen.panel) nav.go({ tab: p.initialTab }, true);
  }, [p.initialTab, nav]);
  const lang = useWinter((s) => s.lang);
  const names = winterCopy(lang).entry;
  const labels = { shelter: names.shelter, home: names.trip, explore: names.map, me: names.settings };
  const tools = { p, nav, unavailable };
  return (
    <>
      {onMap && !unavailable && children}
      <div ref={root} lang={lang} id="ca-content" tabIndex={-1} className={onMap && (!unavailable || view) ? "ca-overlay" : "ca-shell"}>
        {view ? (
          <Overlay {...tools} />
        ) : onMap ? (
          packId !== "central" && !pick && !unavailable ? <DistrictExplore nav={nav} packId={packId} /> : <Explore {...tools} />
        ) : null}
        {/* A draft (including a private start) stays mounted while the map picker is open. */}
        {(!onMap || nav.screen.inlinePick) && (
          <div className="ca-scroll" key={tab} hidden={onMap}>
            <div className="ca-page" data-task={tab}>
              {tab === "start" ? (
                <Start {...tools} />
              ) : tab === "shelter" ? (
                <Shelter nav={nav} unavailable={unavailable} now={p.now} ask={<Ask p={p} nav={nav} />} />
              ) : tab === "home" || tab === "trips" ? (
                // "trips" survives only in old history entries; Trip now holds saved and recent places.
                <Home {...tools} />
              ) : tab === "explore" ? (
                <CityOverview {...tools} />
              ) : (
                <Me nav={nav} removed={removed && !p.trip.from && !p.trip.to} />
              )}
            </div>
          </div>
        )}
        {!view && !pick && tab !== "start" && (
          <nav aria-label={HOME.navigation} className="ca-nav">
            <button id="ca-to-start" onClick={() => nav.go({ tab: "start" })} aria-label={names.start}>
              <House size={21} />
              <span>{names.startLabel}</span>
              <Brand />
            </button>
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((name) => {
              const Icon = tabs[name];
              return (
                <button
                  key={name}
                  id={`ca-nav-${name}`}
                  aria-current={tab === name || (name === "home" && tab === "trips") ? "page" : undefined}
                  onClick={() => {
                    if (tab === name && !nav.screen.map3d && !nav.screen.district) root.current?.querySelector(".ca-scroll")?.scrollTo(0, 0);
                    else nav.go({ tab: name });
                  }}
                >
                  <Icon size={21} />
                  {labels[name]}
                </button>
              );
            })}
          </nav>
        )}
      </div>
      <TripSheet {...tools} removed={() => setRemoved(true)} />
    </>
  );
}
