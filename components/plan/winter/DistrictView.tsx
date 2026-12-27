"use client";

import { placeTitle } from "@/lib/plan/place-names";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Minimize2 } from "lucide-react";
import { DISTRICTS, districtAt } from "@/lib/cold/districts";
import type { CityPin } from "@/lib/cold/city-places";
import { PlaceReading, type Forecasts } from "./Journey";
import { MapAsk, mapContext } from "./MapAsk";
import type { ExploreFilter } from "@/lib/cold/journey";
import { cityVisibility } from "@/lib/cold/place-weather";
import { pointAir } from "@/lib/plan/point";
import { distanceKm } from "@/lib/geo";
import { winterCopy } from "@/lib/cold/copy";
import { delhiNight } from "@/lib/cold/delhi-time";
import { gateFocus, localPoint, streetFocus, streetLocation, type Focus, type StreetPack } from "@/lib/cities/streets";
import { loadStreetPack } from "@/lib/cities/street-pack";
import { useWinter } from "@/store/winter";
import type { Navigation } from "../useNavigation";
import { CityPinCard } from "./CityPinCard";
import { districtRenderer, type CameraMode, type SceneWeather } from "@/components/world/district/renderer";
import { readBrowserDevParams } from "@/components/world/district/dev-params";
import { MapBar } from "./map/MapBar";
import { MapStatus } from "./map/MapStatus";
import { MapSheet, type SheetSnap } from "./map/MapSheet";
import { SceneMarkers } from "./map/SceneMarkers";
import { StreetPicker } from "./map/StreetPicker";
import { ViewMenu, type Steer, type WeatherMode } from "./map/ViewMenu";
import { selectSceneMarkers } from "./map/main-action";
import { placeShelters, resolveInitialFocus, useLiveWeather, useStreetPack } from "./map/useLiveWeather";

/** The Map tab's own scene: no way back, a district switcher and tonight's low instead. */
export type MapRoot = { low: (id: string) => number | null; openDistricts: (id: string) => void };
type Props = { forecasts?: Forecasts; id: string; pins: CityPin[]; nav: Navigation; age: number | null; test?: string; root?: MapRoot };

export default function DistrictView(props: Props) {
  const { id, nav } = props;
  const t = winterCopy(useWinter((s) => s.lang));
  const { pack, failed, setFailed, retry } = useStreetPack(id);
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
        {failed && <button className="ca-chip" onClick={retry}>{t.retry}</button>}
      </section>
    );
  return <Viewer {...props} pack={pack} fail={() => setFailed(true)} />;
}

function Viewer({ pack: initialPack, forecasts, pins, nav, age, test, fail, root }: Props & { pack: StreetPack; fail: () => void }) {
  const lang = useWinter((s) => s.lang);
  const t = winterCopy(lang);
  const fixture = useWinter((s) => s.fixture);
  const dev = useMemo(() => readBrowserDevParams(), []);
  const [pack, setPack] = useState(initialPack);
  const id = pack.id;
  const district = DISTRICTS.find((d) => d.id === id)!;
  const [travelName, setTravelName] = useState<string>();
  const destination = useRef<HTMLSpanElement>(null);
  const localPins = useMemo(() => pins.filter((p) => p.district === id), [pins, id]);
  const first = localPins.find((p) => p.id === nav.screen.placeId);
  const [place, setPlace] = useState(first);
  const at = nav.screen.at;
  const linked = place ? undefined : localPins.find((p) => p.id === nav.screen.placeId);

  const [focus, setFocus] = useState(() => resolveInitialFocus(pack, dev, first, at));

  const [view, setView] = useState(() => ({ point: streetLocation([focus.x, focus.z], pack), heading: 0 }));
  const [goal, setGoal] = useState<CityPin | null>(null);
  const [mode, setMode] = useState<CameraMode>(() => dev.view ?? "aerial");
  const [filter, setFilter] = useState<ExploreFilter>("explore");
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("peek");
  const [clean, setClean] = useState(false);
  useEffect(() => {
    const restore = (event: KeyboardEvent) => {
      if (event.key === "Escape") setClean(false);
    };
    window.addEventListener("keydown", restore);
    return () => window.removeEventListener("keydown", restore);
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
  const [readingTime, setReadingTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setReadingTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const [weatherMode, setWeatherMode] = useState<WeatherMode>("live");
  const [showWind, setShowWind] = useState(true);
  // Measured nearby station PM2.5 only; null without fresh nearby stations (never fall back to modelled estimate).
  const livePm25 = pointAir(view.point, snapshot, readingTime).pm25;
  const sceneWeather: SceneWeather = {
    kind: weatherMode === "live" ? (live?.kind ?? "clear") : weatherMode,
    windFrom: live?.windFrom ?? 315,
    windSpeed: live?.windSpeed ?? 1,
    visibilityM: weatherMode === "live" ? cityVisibility(snapshot, readingTime) : null,
    pm25: livePm25,
    showWind: showWind && !!live && live.windSpeed > 0.2,
  };

  const renderer = useRef<ReturnType<typeof districtRenderer> | null>(null);
  const weatherRef = useRef(sceneWeather);
  const weatherKey = JSON.stringify(sceneWeather);
  useEffect(() => {
    weatherRef.current = JSON.parse(weatherKey);
    renderer.current?.setWeather(weatherRef.current);
  }, [weatherKey]);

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
    const timerId = window.setTimeout(() => {
      if (s.district === pack.id) apply(pack);
      else void loadStreetPack(s.district).then(apply, () => apply(pack));
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [dev.spot, localPins, pins, pack]);

  const picker = nav.screen.panel === "streets";
  const openPicker = () => nav.open("streets");
  const [pin, setPin] = useState<CityPin | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markerRoot = useRef<HTMLDivElement>(null);

  const shelters = useMemo(() => placeShelters(pins, pack, focus), [pins, pack, focus]);

  const selectedSpot = goal ?? place ?? linked;
  const markers = useMemo(() => {
    const nonShelters = pins
      .filter((p) => !p.shelter)
      .map((spot) => ({ spot, point: localPoint(spot.location, pack) }));
    return selectSceneMarkers([...nonShelters, ...shelters], filter, focus, selectedSpot?.id);
  }, [pins, pack, focus, shelters, filter, selectedSpot]);

  const failRef = useRef(fail);
  const lighting = useRef(night);
  useEffect(
    () => () => {
      request.current++;
      renderer.current?.dispose();
      renderer.current = null;
    },
    [],
  );

  useEffect(() => {
    const buttons = markerRoot.current!.querySelectorAll<HTMLElement>(":scope > button");
    const labels = markers.map(({ point, spot }, i) => ({
      point,
      park: spot.kind === "park",
      element: buttons[i],
      // Clear of the shelter beacon, or of the top of the 42 m arch
      lift: spot.shelter ? 21 : focus.monument && Math.hypot(point[0] - focus.x, point[1] - focus.z) < 30 ? 45 : 3,
      keep: spot.id === selectedSpot?.id,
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
        destination: destination.current,
        onView(point, heading) {
          setView({ point, heading });
        },
        onTravel(name) {
          setGoal(null);
          setTravelName(name);
        },
        onRecenter(nextAt, from) {
          const token = ++request.current;
          const location = streetLocation(nextAt, from);
          const nextId = districtAt(location).id;
          const arrive = (next: StreetPack) => {
            if (token !== request.current) return;
            const [x, z] = localPoint(location, next);
            const road = streetFocus(next, [x, z]);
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
  }, [pack, focus, night, markers, shelters, selectedSpot, dev.quality, dev.view]);

  useEffect(() => {
    renderer.current?.setMotion(moving);
  }, [moving, pack, focus, night, markers, shelters]);

  const steer = useCallback((next: Steer) => renderer.current?.steering(next), []);
  const districtLabel = t.districtName(district);
  const title =
    (goal && distanceKm(view.point, goal.location) <= 0.035
      ? goal.name
      : travelName ?? (place?.name || linked?.name || focus.name)) || t.city.local;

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
    setMode("aerial");
    setGoal(spot);
    const [x, z] = localPoint(spot.location, pack);
    const gate = gateFocus(pack);
    if (gate && spot.name === gate.name && Math.hypot(x - focus.x, z - focus.z) < 140) {
      setFocus(gate);
    }
    renderer.current?.visit(spot.location);
  }

  function openDistrictShelters() {
    void useWinter.getState().loadDistrict(id);
    nav.go({ tab: "shelter" });
  }

  const sheetFull = sheetSnap === "full";

  return (
    <section className={"ca-streets" + (night ? " is-night" : "") + (clean ? " is-clean" : "")} lang={lang}>
      <canvas ref={canvas} aria-hidden />
      <span className="ca-destination-dot" ref={destination} hidden aria-hidden />

      <SceneMarkers
        markerRoot={markerRoot}
        markers={markers}
        selectedId={selectedSpot?.id}
        lang={lang}
        inert={sheetFull}
        onSelect={setPin}
      />

      {!clean && (
        <div className="ca-map-chrome" inert={sheetFull || undefined}>
          <div className="ca-map-left-top">
            <MapBar
              lang={lang}
              districtLabel={districtLabel}
              onSearch={openPicker}
              onBack={root ? undefined : nav.back}
              askMic={
                <MapAsk
                  inline
                  lang={lang}
                  nav={nav}
                  fixture={fixture}
                  context={() =>
                    mapContext({
                      view,
                      pins,
                      snapshot,
                      now: readingTime,
                      district: { id, name: districtLabel },
                      filter,
                      camera: mode === "street" ? "street" : "aerial",
                      spotName: title ?? null,
                    })
                  }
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
                      setSheetSnap("half");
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
              }
            />
          </div>

          <div className="ca-map-top-right">
            <MapStatus point={view.point} forecasts={forecasts} snapshot={snapshot} now={readingTime} lang={lang} test={test} />
            <ViewMenu
              lang={lang}
              mode={mode}
              setMode={(next) => {
                setMode(next);
                renderer.current?.move(next);
              }}
              night={night}
              toggleNight={() => setNight((n) => !n)}
              moving={moving}
              toggleMoving={() => setMoving((m) => !m)}
              weatherMode={weatherMode}
              setWeatherMode={setWeatherMode}
              liveWeather={live}
              showWind={showWind}
              setShowWind={setShowWind}
              steer={steer}
              onZoomIn={() => renderer.current?.zoom(0.72)}
              onZoomOut={() => renderer.current?.zoom(1.4)}
              onFaceNorth={() => renderer.current?.faceNorth()}
              onRotate={() => renderer.current?.rotate(Math.PI / 4)}
              onReset={() => renderer.current?.move(mode, true)}
              onHideControls={() => setClean(true)}
              packDate={pack.date}
            />
          </div>
        </div>
      )}

      <span className="ca-map-credit">© OpenStreetMap</span>

      {!clean && (
        <MapSheet
          snap={sheetSnap}
          setSnap={setSheetSnap}
          title={placeTitle(title, lang)}
          districtLabel={districtLabel}
          onOpenDistricts={root ? () => root.openDistricts(id) : undefined}
          view={view}
          pins={pins}
          selectedPlace={place ?? linked ?? null}
          goal={goal}
          filter={filter}
          setFilter={setFilter}
          night={night}
          forecasts={forecasts}
          snapshot={snapshot}
          now={readingTime}
          lang={lang}
          test={test}
          onVisit={viewPin}
          onInspect={setPin}
          onClearGoal={() => {
            renderer.current?.stop();
            setGoal(null);
          }}
          onOpenShelters={openDistrictShelters}
        />
      )}

      {clean && (
        <button
          type="button"
          className="ca-restore ca-icon ca-surface"
          aria-label={lang === "hi" ? "नियंत्रण दिखाएँ" : "Show controls"}
          onClick={() => setClean(false)}
        >
          <Minimize2 size={18} />
        </button>
      )}

      {picker && !pin && (
        <StreetPicker
          pack={pack}
          district={district}
          focus={focus}
          pins={localPins}
          choose={choose}
          show={setPin}
          close={nav.back}
          test={test}
        />
      )}

      {pin && (
        <CityPinCard
          pin={pin}
          age={age}
          test={test}
          close={() => setPin(null)}
          show={() => viewPin(pin)}
          reading={<PlaceReading spot={pin} snapshot={snapshot} now={readingTime} lang={lang} detail />}
        />
      )}
    </section>
  );
}
