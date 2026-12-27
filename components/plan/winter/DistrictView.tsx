"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BedDouble,
  Box,
  Building2,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  CloudHail,
  CloudRain,
  CloudSun,
  Navigation2,
  Pause,
  Play,
  RotateCcw,
  Snowflake,
  Wind,
  X,
  LocateFixed,
  MapPin,
  Minus,
  Moon,
  Plus,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sun,
  View,
} from "lucide-react";
import { DISTRICTS, districtAt, type District } from "@/lib/cold/districts";
import type { CityPin } from "@/lib/cold/city-places";
import { Conditions, Journey, PlaceReading, PlaceIcon, type Forecasts } from "./Journey";
import { MapAsk, mapContext } from "./MapAsk";
import type { ExploreFilter } from "@/lib/cold/journey";
import type { LiveSnapshot } from "@/types/live";
import { cityVisibility } from "@/lib/cold/place-weather";
import { distanceKm } from "@/lib/geo";
import { winterCopy } from "@/lib/cold/copy";
import { gateFocus, localPoint, streetFocus, streetLocation, type Focus, type StreetPack } from "@/lib/cities/streets";
import { loadStreetPack } from "@/lib/cities/street-pack";
import { useWinter } from "@/store/winter";
import type { Navigation } from "../useNavigation";
import { Sheet } from "../Sheet";
import { CityPinCard } from "./CityPinCard";
import { districtRenderer, type CameraMode, type SceneWeather } from "@/components/world/district/renderer";
import { readBrowserDevParams } from "@/components/world/district/dev-params";
import { delhiNight } from "@/lib/cold/delhi-time";
import { weatherFromCode, type WeatherKind } from "@/components/world/district/weather";

/** The Map tab's own scene: no way back, a district switcher and tonight's low instead. */
export type MapRoot = { low: (id: string) => number | null; openDistricts: (id: string) => void };
type Props = { forecasts?: Forecasts; id: string; pins: CityPin[]; nav: Navigation; age: number | null; test?: string; root?: MapRoot };
/** The live weather the scene shows: Open-Meteo, as the air-quality snapshot carries it. */
type LiveWeather = {
  windFrom: number;
  windSpeed: number;
  humidity: number | null;
  visibilityM: number | null;
  kind: WeatherKind;
};
function useLiveWeather() {
  const fixture = useWinter(s => s.fixture);
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [live, setLive] = useState<LiveWeather | null>();
  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = () => fetch("/api/air-quality/live" + (fixture ? "?fixture=" + encodeURIComponent(fixture) : ""), { signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(10000)]) })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        setSnapshot(Array.isArray(body?.stations) && Array.isArray(body?.zones) ? body : null);
        const w = body?.weather;
        if (!w || !Number.isFinite(w.windSpeed) || !Number.isFinite(w.windFrom)) return setLive(null);
        const now = Date.now();
        const hour = (body.fog?.hourly as { time: string; visibilityM: number | null; weatherCode: number | null }[] | undefined)
          ?.filter((h) => Date.parse(h.time) <= now)
          .at(-1);
        setLive({
          windFrom: w.windFrom,
          windSpeed: w.windSpeed,
          humidity: w.humidity ?? null,
          visibilityM: hour?.visibilityM ?? null,
          kind: weatherFromCode(hour?.weatherCode, w.precipitation ?? 0),
        });
      })
      .catch(() => { if (!ctrl.signal.aborted) { setLive(null); setSnapshot(null); } });
    void refresh();
    const interval = setInterval(() => { if (!document.hidden) void refresh(); }, 15 * 60_000);
    return () => {
      ctrl.abort();
      clearInterval(interval);
    };
  }, [fixture]);
  return { live, snapshot };
}
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compassPoint = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
type WeatherMode = "live" | Exclude<WeatherKind, "clear">;
const HINT_KEY = "clearair-street-hint";
type Steer = { f?: number; r?: number; turn?: number };
/** Moves while held, by mouse, touch or pen; stops on release or when the pointer is lost. */
function HoldButton({ label, steer, next, children }: { label: string; steer: (s: Steer) => void; next: Steer; children: ReactNode }) {
  const halt = () => steer({ f: 0, r: 0, turn: 0 });
  return (
    <button
      className="ca-icon"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!e.repeat) steer(next);
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") halt();
      }}
      onBlur={halt}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        steer(next);
      }}
      onPointerUp={halt}
      onPointerCancel={halt}
      onLostPointerCapture={halt}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

const fullness = (s: NonNullable<CityPin["shelter"]>) =>
  !s.lastNight ? "unknown" : s.lastNight.used >= s.capacity ? "full" : s.lastNight.used >= s.capacity * 0.85 ? "busy" : "space";

export default function DistrictView(props: Props) {
  const { id, nav } = props;
  const t = winterCopy(useWinter((s) => s.lang));
  const [pack, setPack] = useState<StreetPack>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let left = false;
    const start = window.setTimeout(
      () =>
        loadStreetPack(id).then(
          (body) => !left && setPack(body),
          () => !left && setFailed(true),
        ),
      0,
    );
    return () => {
      clearTimeout(start);
      left = true;
    };
  }, [id, attempt]);
  if (!pack || failed)
    return (
      <section className="ca-surface ca-warm">
        {props.root ? (
          <button className="ca-link" onClick={() => props.root?.openDistricts(id)}>
            {t.city.switchDistrict}
            <ChevronDown size={16} />
          </button>
        ) : (
          <button className="ca-link" onClick={nav.back}>
            <ArrowLeft size={16} />
            {t.city.returnLabel}
          </button>
        )}
        <p role="status">{failed ? t.city.failed : t.city.loading}</p>
        {failed && (
          <button
            className="ca-chip"
            onClick={() => {
              setPack(undefined);
              setFailed(false);
              setAttempt((i) => i + 1);
            }}
          >
            {t.retry}
          </button>
        )}
      </section>
    );
  return <Viewer {...props} pack={pack} fail={() => setFailed(true)} />;
}

function Viewer({ pack: initialPack, forecasts, pins, nav, age, test, fail, root }: Props & { pack: StreetPack; fail: () => void }) {
  const lang = useWinter((s) => s.lang),
    t = winterCopy(lang);
  const fixture = useWinter((s) => s.fixture);
  const dev = useMemo(() => readBrowserDevParams(), []);
  const [pack, setPack] = useState(initialPack);
  const id = pack.id;
  const district = DISTRICTS.find((d) => d.id === id)!;
  const low = root?.low(id);
  const [travelName, setTravelName] = useState<string>();
  const destination = useRef<HTMLSpanElement>(null);
  const localPins = useMemo(() => pins.filter((p) => p.district === id), [pins, id]);
  const first = localPins.find((p) => p.id === nav.screen.placeId);
  const [place, setPlace] = useState(first);
  const at = nav.screen.at;
  // Opened from Shelter, the city's place list may arrive after the scene: name the place once it does.
  const linked = place ? undefined : localPins.find((p) => p.id === nav.screen.placeId);

  const [focus, setFocus] = useState(() => {
    if (dev.spot === "india-gate") return gateFocus(pack) ?? streetFocus(pack);
    if (dev.spot === "street") return streetFocus(pack);
    if (dev.spot && dev.spot !== "shelter") {
      try {
        return streetFocus(pack, undefined, dev.spot);
      } catch {
        return streetFocus(pack);
      }
    }
    if (first) {
      const [x,z] = localPoint(first.location, pack);
      const gate = gateFocus(pack);
      return gate && first.name === gate.name ? gate : { ...streetFocus(pack, [x,z]), x, z, name: first.name };
    }
    if (at) return streetFocus(pack, localPoint(at, pack));
    // The map opens on a named street with a long sight line. Keep the landmark preview's destination.
    return root ? streetFocus(pack) : (gateFocus(pack) ?? streetFocus(pack));
  });
  const [view, setView] = useState(() => ({point: streetLocation([focus.x, focus.z], pack), heading: 0}));
  const [goal, setGoal] = useState<CityPin | null>(null);
  const [mode, setMode] = useState<CameraMode>(() => dev.view ?? "aerial");
  const [filter, setFilter] = useState<ExploreFilter>("explore");
  const [clean, setClean] = useState(false);
  useEffect(() => {
    const restore = (event: KeyboardEvent) => { if (event.key === "Escape") setClean(false); };
    window.addEventListener("keydown",restore);
    return () => window.removeEventListener("keydown",restore);
  }, []);
  const [night, setNight] = useState(() => delhiNight(new Date(), dev.hour));
  const [moving, setMoving] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setMoving(!preference.matches);
    preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);
  const { live, snapshot } = useLiveWeather();
  const [readingTime,setReadingTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setReadingTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("live");
  const [showWind, setShowWind] = useState(true);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
    } catch {
      return;
    }
    const show = setTimeout(() => setHint(true), 900);
    const hide = setTimeout(() => setHint(false), 6500);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, []);
  const closeHint = () => {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {}
  };
  const sceneWeather: SceneWeather = {
    kind: weatherMode === "live" ? (live?.kind ?? "clear") : weatherMode,
    windFrom: live?.windFrom ?? 315,
    windSpeed: live?.windSpeed ?? 1,
    visibilityM: weatherMode === "live" ? cityVisibility(snapshot, readingTime) : null,
    showWind: showWind && !!live && live.windSpeed > 0.2,
  };
  const renderer = useRef<ReturnType<typeof districtRenderer> | null>(null);
  const weatherRef = useRef(sceneWeather);
  const weatherKey = JSON.stringify(sceneWeather);
  // Kept current before the scene effect below reads it, and handed to a live scene without a rebuild.
  useEffect(() => {
    weatherRef.current = JSON.parse(weatherKey);
    renderer.current?.setWeather(weatherRef.current);
  }, [weatherKey]);
  const compass = useRef<HTMLSpanElement>(null);
  // Ignore late district downloads after a manual jump or unmount.
  const request = useRef(0);
  const jump = useRef(false);
  const devShelterApplied = useRef(false);
  useEffect(() => {
    if (dev.spot !== "shelter" || devShelterApplied.current) return;
    const s = localPins.find((p) => p.shelter) ?? pins.find((p) => p.shelter);
    if (!s) return;
    let cancelled = false;
    const apply = (targetPack: StreetPack) => {
      if (cancelled || devShelterApplied.current) return;
      devShelterApplied.current = true;
      const [x, z] = localPoint(s.location, targetPack);
      jump.current = true;
      setPack(targetPack);
      setFocus({ ...streetFocus(targetPack, [x, z]), x, z, name: s.name });
      setPlace(s);
    };
    const id = window.setTimeout(() => {
      if (s.district === pack.id) apply(pack);
      else void loadStreetPack(s.district).then(apply, () => apply(pack));
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [dev.spot, localPins, pins, pack]);
  // The search sheet is a history entry, so Back closes it and leaves the scene open.
  const picker = nav.screen.panel === "streets";
  const openPicker = () => nav.open("streets");
  // Camera tools start collapsed; the scene, place name and way back stay in view.
  const [tools, setTools] = useState(false);
  const [pin, setPin] = useState<CityPin | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markerRoot = useRef<HTMLDivElement>(null);
  // Every located shelter in the scene, this district's or a neighbour's, is built in 3D and labelled.
  // DUSIB often gives several shelters (tents at one hospital gate) the same point: set them side by side.
  const shelters = useMemo(() => {
    const placed: { spot: CityPin; point: [number, number] }[] = [];
    const origins: [number, number][] = [];
    for (const spot of pins) {
      if (!spot.shelter) continue;
      const point = localPoint(spot.location, pack);
      if (Math.hypot(point[0] - focus.x, point[1] - focus.z) >= 355) continue;
      const twins = origins.filter((o) => Math.hypot(o[0] - point[0], o[1] - point[1]) < 12).length;
      origins.push([point[0], point[1]]);
      if (twins) {
        const a = twins * 2.1;
        point[0] += Math.cos(a) * 24;
        point[1] += Math.sin(a) * 24;
      }
      placed.push({ spot, point });
    }
    return placed;
  }, [pins, pack, focus]);
  const markers = useMemo(() => {
    const local = pins
      .filter((p) => p !== place && !p.shelter)
      .map((spot) => ({ spot, point: localPoint(spot.location, pack) }))
      .filter(({ point }) => Math.hypot(point[0] - focus.x, point[1] - focus.z) < 355);
    if (place && !place.shelter) local.unshift({ spot: place, point: localPoint(place.location, pack) });
    const distance = (p: [number, number]) => Math.hypot(p[0] - focus.x, p[1] - focus.z);
    return [...local, ...shelters].sort((a, b) => Number(b.spot === place) - Number(a.spot === place)
      || distance(a.point) - distance(b.point));
  }, [place, pins, pack, focus, shelters]);
  const failRef = useRef(fail);
  const lighting = useRef(night);
  useEffect(() => () => {
    request.current++;
    renderer.current?.dispose();
    renderer.current = null;
  }, []);
  useEffect(() => {
    const buttons = markerRoot.current!.querySelectorAll<HTMLElement>(":scope > button");
    const labels = markers.map(({ point, spot }, i) => ({
      point, park: spot.kind === "park", element: buttons[i], lift: spot.shelter ? 21 : 3, keep: spot === place,
    }));
    const buildings = shelters.map(({ spot, point }) => ({ id: spot.id, point, section: spot.shelter!.section }));
    try {
      const current = renderer.current;
      if (current && lighting.current === night && !jump.current) {
        current.replaceWorld(pack, focus, buildings, labels);
        return;
      }
      const oldPose = jump.current ? undefined : current?.pose();
      current?.dispose();
      renderer.current = null;
      jump.current = false;
      lighting.current = night;
      const r = districtRenderer(canvas.current!, pack, focus, night, failRef.current, labels, {
        shelters: buildings,
        weather: weatherRef.current,
        quality: dev.quality,
        compass: compass.current,
        destination: destination.current,
        onView(point, heading) { setView({point, heading}); },
        onTravel(name) {
          setGoal(null);
          setTravelName(name);
          setHint(false);
        },
        onRecenter(at, from) {
          const token = ++request.current;
          const location = streetLocation(at, from);
          const nextId = districtAt(location).id;
          const arrive = (next: StreetPack) => {
            if (token !== request.current) return;
            const [x, z] = localPoint(location, next);
            const road = streetFocus(next, [x, z]);
            // Preserve the exact camera centre, including parks and other off-road points.
            setPack(next);
            const gate = gateFocus(next);
            setFocus(gate && Math.hypot(gate.x - x, gate.z - z) < 125 ? gate : { ...road, x, z });
            setPlace(undefined);
            setTravelName(road.name);
          };
          if (nextId === from.id) arrive(from);
          else void loadStreetPack(nextId).then(arrive, () => arrive(from));
        },
      });
      renderer.current = r;
      if (oldPose) r.restore(oldPose);
      else r.move(dev.view ?? "aerial", true);
    } catch {
      failRef.current();
    }
  }, [pack, focus, night, markers, shelters, place, dev.quality, dev.view]);
  useEffect(() => {
    renderer.current?.setMotion(moving);
  }, [moving, pack, focus, night, markers, shelters]);
  const steer = useCallback((next: Steer) => renderer.current?.steering(next), []);
  const kind = sceneWeather.kind;
  const windKmh = live ? Math.round(live.windSpeed * 3.6) : null;

  function choose(f: Focus, spot?: CityPin) {
    request.current++;
    setGoal(null);
    jump.current = true;
    setTravelName(undefined);
    setFocus(f);
    setMode("aerial");
    setPlace(spot);
    if (picker) nav.back();
    setPin(null);
  }
  function viewPin(spot: CityPin) {
    if (picker) nav.back();
    setPin(null);
    setHint(false);
    setMode("aerial");
    setGoal(spot);
    const [x,z] = localPoint(spot.location, pack);
    const gate = gateFocus(pack);
    if (gate && spot.name === gate.name && Math.hypot(x - focus.x, z - focus.z) < 140) {
      setFocus(gate);
    }
    renderer.current?.visit(spot.location);
  }
  return (
    <section className={"ca-streets" + (night ? " is-night" : "") + (clean ? " is-clean" : "")} lang={lang}>
      <canvas ref={canvas} aria-hidden />
      <span className="ca-destination-dot" ref={destination} hidden aria-hidden />
      <div ref={markerRoot} className="ca-place-markers">
        {markers.map(({ spot }) =>
          spot.shelter ? (
            <button
              key={spot.id}
              className={"ca-shelter-tag is-" + fullness(spot.shelter) + (spot === place ? " is-current" : "")}
              onClick={() => setPin(spot)}
              hidden
            >
              <BedDouble size={16} aria-hidden />
              <span>
                <strong>{spot.name}</strong>
                <small>
                  {spot.shelter.lastNight
                    ? t.city.bedsShort(spot.shelter.lastNight.used, spot.shelter.capacity)
                    : t.section[spot.shelter.section]}
                </small>
              </span>
            </button>
          ) : (
            <button key={spot.id} className="ca-shelter-tag ca-place-tag" aria-label={spot.name} onClick={() => setPin(spot)} hidden>
              <PlaceIcon spot={spot} /><span><strong>{spot.name}</strong>
                <PlaceReading spot={spot} snapshot={snapshot} now={readingTime} lang={lang}/>
              </span>
            </button>
          ),
        )}
      </div>
      <div className="ca-street-head ca-surface">
        <div className="ca-street-title">
          {root ? (
            <button id="ca-street-district" className="ca-district-switch" onClick={() => root.openDistricts(id)} aria-label={`${t.districtName(district)}, ${t.city.switchDistrict}`}>
              <span>{t.districtName(district)}</span>
              <ChevronDown size={17} aria-hidden />
            </button>
          ) : (
            <button id="ca-street-back" className="ca-link" onClick={nav.back}>
              <ArrowLeft size={18} />
              {t.city.returnLabel}
            </button>
          )}
          <h1>{goal && distanceKm(view.point, goal.location) <= 0.035 ? goal.name : (travelName ?? (place?.name || linked?.name || focus.name)) || t.city.local}</h1>
          {low != null && <strong className="ca-street-low">{t.tonight(low)}</strong>}
        </div>
        <button id="ca-street-search" className="ca-street-search" onClick={openPicker}>
          <Search size={17} aria-hidden />
          {t.city.searchIn(t.districtName(district))}
        </button>
      </div>
      <div className="ca-zoom-pad ca-surface">
        <button className="ca-icon" aria-label={t.city.zoomIn} onClick={() => renderer.current?.zoom(0.72)}>
          <Plus size={20} />
        </button>
        <button className="ca-icon" aria-label={t.city.zoomOut} onClick={() => renderer.current?.zoom(1.4)}>
          <Minus size={20} />
        </button>
      </div>
      {tools && (
      <div id="ca-scene-tools" className="ca-scene-tools ca-surface">
        <button className="ca-icon" title={lang === "hi" ? "नियंत्रण छिपाएँ" : "Hide controls"} aria-label={lang === "hi" ? "नियंत्रण छिपाएँ" : "Hide controls"} onClick={() => { setClean(true); setTools(false); closeHint(); }}>
          <Maximize2 size={18}/>
        </button>
        <button className="ca-icon" aria-label={night ? t.city.day : t.city.night} onClick={() => setNight(!night)}>
          {night ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button className="ca-icon" aria-label={t.city.rotate} onClick={() => renderer.current?.rotate(Math.PI / 4)}>
          <RotateCw size={19} />
        </button>
        <button className="ca-icon" aria-label={t.city.reset} onClick={() => renderer.current?.move(mode, true)}>
          <LocateFixed size={19} />
        </button>
      </div>
      )}
      {clean && <button className="ca-restore ca-icon ca-surface" aria-label={lang === "hi" ? "नियंत्रण दिखाएँ" : "Show controls"} onClick={() => setClean(false)}><Minimize2 size={18}/></button>}
      <div className="ca-scene-hud ca-surface">
        <button className="ca-compass" onClick={() => renderer.current?.faceNorth()} aria-label={t.city.faceNorth}>
          <span ref={compass} className="ca-compass-rose" aria-hidden>
            <b>N</b>
            {showWind && live && live.windSpeed > 0.2 && (
              <i className="ca-compass-wind" style={{ transform: `rotate(${live.windFrom + 180}deg)` }} />
            )}
          </span>
        </button>
        <div className="ca-hud-text">
          <span>
            <Wind size={14} aria-hidden />
            {live ? (live.windSpeed < 0.3 ? t.city.calm : t.city.windFrom(compassPoint(live.windFrom), windKmh!)) : live === null ? t.city.weatherUnavailable : t.loading}
          </span>
          {weatherMode === "live" && <span>© OpenStreetMap · {pack.date}</span>}
          {weatherMode !== "live" && <span className="ca-preview-tag">{t.city.preview}</span>}
        </div>
        <button className="ca-icon" aria-expanded={weatherOpen} aria-controls={weatherOpen ? "ca-weather" : undefined} aria-label={t.city.weather} onClick={() => {
            setWeatherOpen(!weatherOpen);
            setTools(false);
          }}>
          {kind === "snow" ? <Snowflake size={19} /> : kind === "hail" ? <CloudHail size={19} /> : kind === "rain" ? <CloudRain size={19} /> : <CloudSun size={19} />}
        </button>
      </div>
      {weatherOpen && (
        <div id="ca-weather" className="ca-weather ca-surface" role="group" aria-label={t.city.weather}>
          <div className="ca-cold-head">
            <strong>{t.city.weather}</strong>
            <button className="ca-icon" aria-label={t.city.close} onClick={() => setWeatherOpen(false)}>
              <X size={17} />
            </button>
          </div>
          {(
            [
              ["live", <CloudSun key="l" size={17} />, t.city.liveWeather(live ? t.city.kind[live.kind] : null)],
              ["rain", <CloudRain key="r" size={17} />, t.city.kind.rain],
              ["hail", <CloudHail key="h" size={17} />, t.city.kind.hail],
              ["snow", <Snowflake key="s" size={17} />, t.city.kind.snow],
            ] as const
          ).map(([value, icon, label]) => (
            <button key={value} className="ca-row" aria-pressed={weatherMode === value} onClick={() => setWeatherMode(value)}>
              {icon}
              <span className="flex-1">{label}</span>
            </button>
          ))}
          <p className="ca-note">{t.city.weatherNote}</p>
          <label className="ca-row ca-toggle">
            <Wind size={17} aria-hidden />
            <span className="flex-1">{t.city.windStreaks}</span>
            <input type="checkbox" checked={showWind} onChange={(e) => setShowWind(e.target.checked)} />
          </label>
          <p className="ca-note">Open-Meteo · {t.city.windNote}</p>
        </div>
      )}
      <div className="ca-move-pad" role="group" aria-label={t.city.move}>
        <HoldButton label={t.city.turnLeft} steer={steer} next={{ turn: -1 }}>
          <RotateCcw size={18} />
        </HoldButton>
        <HoldButton label={t.city.forward} steer={steer} next={{ f: 1 }}>
          <ArrowUp size={19} />
        </HoldButton>
        <HoldButton label={t.city.turnRight} steer={steer} next={{ turn: 1 }}>
          <RotateCw size={18} />
        </HoldButton>
        <HoldButton label={t.city.left} steer={steer} next={{ r: -1 }}>
          <ChevronLeft size={20} />
        </HoldButton>
        <HoldButton label={t.city.backward} steer={steer} next={{ f: -1 }}>
          <ArrowDown size={19} />
        </HoldButton>
        <HoldButton label={t.city.right} steer={steer} next={{ r: 1 }}>
          <ChevronRight size={20} />
        </HoldButton>
      </div>
      {hint && (
        <div className="ca-nav-hint ca-surface" role="status">
          <Navigation2 size={18} aria-hidden />
          <p>{t.city.navHint}</p>
          <button className="ca-icon" aria-label={t.city.close} onClick={closeHint}>
            <X size={17} />
          </button>
        </div>
      )}
      <Conditions view={view} forecasts={forecasts} snapshot={snapshot} lang={lang} test={test} />
      <div className="ca-scene-bottom">
        <Journey view={view} pins={pins} goal={goal} visit={viewPin} inspect={setPin} clear={() => { renderer.current?.stop(); setGoal(null); }} filter={filter} setFilter={setFilter}
          test={test} lang={lang} snapshot={snapshot} now={readingTime} date={pack.date} note={t.city.sceneNote}
          districtShelters={() => { void useWinter.getState().loadDistrict(id); nav.go({ tab: "shelter" }); }} />
        <div className="ca-street-modes ca-surface">
          <button
            aria-pressed={mode === "aerial"}
            onClick={() => {
              setMode("aerial");
              renderer.current?.move("aerial");
            }}
          >
            <Box size={17} />
            {t.city.aerial}
          </button>
          <button
            aria-pressed={mode === "street"}
            onClick={() => {
              setMode("street");
              renderer.current?.move("street");
            }}
          >
            <View size={17} />
            {t.city.street}
          </button>
          <button id="ca-motion" aria-label={moving ? t.city.pause : t.city.play} title={moving ? t.city.pause : t.city.play} onClick={() => setMoving(!moving)}>
            {moving ? <Pause size={17} /> : <Play size={17} />}
            <span>{moving ? t.city.pause : t.city.play}</span>
          </button>
          <button aria-pressed={tools} aria-controls={tools ? "ca-scene-tools" : undefined} onClick={() => {
              setTools(!tools);
              setWeatherOpen(false);
            }}>
            <SlidersHorizontal size={17} />
            {t.city.tools}
          </button>
        </div>
      </div>
      {picker && !pin && (
        <Picker
          pack={pack}
          focus={focus}
          district={district}
          pins={localPins}
          choose={choose}
          show={setPin}
          close={nav.back}
          test={test}
        />
      )}
      <MapAsk
        lang={lang}
        nav={nav}
        fixture={fixture}
        context={() => mapContext({
          view, pins, snapshot, now: readingTime, district: { id, name: t.districtName(district) }, filter, camera: mode === "street" ? "street" : "aerial",
          spotName: travelName ?? (place?.name || linked?.name || focus.name) ?? null,
        })}
        controls={{
          visit: (placeId) => {
            const spot = pins.find((p) => p.id === placeId);
            if (spot) viewPin(spot);
          },
          goto: (point, name, districtId) => {
            const spot = pins.find((p) => p.name === name && p.district === districtId);
            if (districtId === id) {
              if (spot) viewPin(spot);
              else {
                setGoal(null);
                renderer.current?.visit(point);
              }
            } else if (root) nav.go({ tab: "explore", overview: districtId, ...(spot ? { placeId: spot.id } : { at: point }) }, true);
            else nav.go({ tab: "explore", district: districtId, ...(spot ? { placeId: spot.id } : { at: point }) });
          },
          filter: (next) => {
            renderer.current?.stop();
            setGoal(null);
            setFilter(next);
          },
          camera: (next) => {
            if (next === "zoom_in") renderer.current?.zoom(0.72);
            else if (next === "zoom_out") renderer.current?.zoom(1.4);
            else {
              setMode(next);
              renderer.current?.move(next);
            }
          },
        }}
      />
      {pin && <CityPinCard pin={pin} age={age} test={test} close={() => setPin(null)} show={() => viewPin(pin)} reading={<PlaceReading spot={pin} snapshot={snapshot} now={readingTime} lang={lang} detail/>} />}
    </section>
  );
}

type PickerProps = {
  pack: StreetPack;
  district: District;
  focus: Focus;
  pins: CityPin[];
  choose: (f: Focus) => void;
  show: (s: CityPin) => void;
  close: () => void;
  test?: string;
};
function Picker({ pack, district, focus, pins, choose, show, close, test }: PickerProps) {
  const t = winterCopy(useWinter((s) => s.lang));
  const [query, setQuery] = useState("");
  const map = useRef<HTMLCanvasElement>(null);
  const frame = useMemo(() => {
    const ring = district.rings[0].map(([lon, lat]) => localPoint({ lat, lon }, pack));
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    const x0 = Math.min(...xs),
      z0 = Math.min(...zs),
      dx = Math.max(...xs) - x0,
      dz = Math.max(...zs) - z0;
    const scale = Math.min(860 / dx, 510 / dz);
    return { ring, scale, left: 450 - (x0 + dx / 2) * scale, top: 275 - (z0 + dz / 2) * scale };
  }, [district, pack]);
  useEffect(() => {
    const c = map.current!.getContext("2d")!;
    const { ring, scale, left, top } = frame;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 900, 550);
    c.setTransform(scale, 0, 0, scale, left, top);
    c.beginPath();
    ring.forEach(([x, z]) => c.lineTo(x, z));
    c.closePath();
    c.fillStyle = "#e0e7da";
    c.fill();
    c.strokeStyle = "#567367";
    c.lineWidth = 3 / scale;
    c.stroke();
    for (const [rank, , p] of pack.roads) {
      if (rank > 3) continue;
      c.strokeStyle = rank <= 1 ? "#648182" : "#b3c1b6";
      c.lineWidth = (rank <= 1 ? 2.6 : 1.1) / scale;
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      c.stroke();
    }
    for (const p of pins) {
      const [x, z] = localPoint(p.location, pack);
      c.beginPath();
      c.arc(x, z, (p.shelter ? 10 : 7) / scale, 0, 2 * Math.PI);
      c.fillStyle = p.shelter ? "#065651" : "#29415c";
      c.fill();
      c.strokeStyle = "#fff";
      c.lineWidth = 2 / scale;
      c.stroke();
    }
    c.beginPath();
    c.arc(focus.x, focus.z, 16 / scale, 0, 2 * Math.PI);
    c.fillStyle = "#fff";
    c.fill();
    c.lineWidth = 7 / scale;
    c.strokeStyle = "#0d343b";
    c.stroke();
  }, [frame, pack, pins, focus]);
  const term = query.trim().toLowerCase();
  const names = useMemo(() => [...new Set(pack.roads.map((r) => r[1]).filter(Boolean))].sort(), [pack]);
  const gate = gateFocus(pack);
  const matches = names.filter((name) => name.toLowerCase().includes(term));
  const places = pins.filter((p) => p.name.toLowerCase().includes(term));
  return (
    <Sheet title={t.districtName(district)} close={close}>
      <div className="ca-warm">
        {test && <p className="ca-note">{test}</p>}
        <p className="ca-note">{t.city.hint}</p>
        <canvas
          aria-hidden
          ref={map}
          width={900}
          height={550}
          className="ca-local-map"
          onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            const x = (((e.clientX - b.left) * 900) / b.width - frame.left) / frame.scale,
              z = (((e.clientY - b.top) * 550) / b.height - frame.top) / frame.scale;
            let closest: CityPin | undefined,
              dist = 30 / frame.scale;
            for (const p of pins) {
              const [a, b] = localPoint(p.location, pack);
              const d = Math.hypot(a - x, b - z);
              if (d < dist) {
                dist = d;
                closest = p;
              }
            }
            if (closest) show(closest);
            else choose(streetFocus(pack, [x, z]));
          }}
        />
        <input
          type="search"
          className="ca-input"
          aria-label={t.city.search}
          placeholder={t.city.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        {gate && gate.name.toLowerCase().includes(term) && (
          <button className="ca-row" onClick={() => choose(gate)}>
            <MapPin size={17} />
            {gate.name}
          </button>
        )}
        {!places.length && !matches.length && !gate?.name.toLowerCase().includes(term) && <p role="status">{t.city.noMatches}</p>}
        <div className="ca-street-results">
          {places.map((s) => (
            <button key={s.id} className="ca-row" onClick={() => show(s)}>
              {s.shelter ? <BedDouble size={18} /> : <Building2 size={18} />}
              {s.name}
            </button>
          ))}
          {matches.map((name) => (
            <button className="ca-row" key={name} onClick={() => choose(streetFocus(pack, undefined, name))}>
              <MapPin size={17} />
              {name}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
