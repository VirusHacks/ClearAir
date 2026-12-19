"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BedDouble,
  Box,
  Building2,
  ChevronRight,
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
import { DISTRICTS, type District } from "@/lib/cold/districts";
import type { CityPin } from "@/lib/cold/city-places";
import { winterCopy } from "@/lib/cold/copy";
import { districtFile, gateFocus, localPoint, streetFocus, type Focus, type StreetPack } from "@/lib/cities/streets";
import { useWinter } from "@/store/winter";
import type { Navigation } from "../useNavigation";
import { Sheet } from "../Sheet";
import { CityPinCard } from "./CityPinCard";
import { districtRenderer, type CameraMode } from "@/components/world/district/renderer";

type Props = { id: string; pins: CityPin[]; nav: Navigation; age: number | null; test?: string };

export default function DistrictView(props: Props) {
  const { id, nav } = props;
  const t = winterCopy(useWinter((s) => s.lang));
  const [pack, setPack] = useState<StreetPack>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      const res = await fetch(districtFile(id), { signal: ctrl.signal });
      if (!res.ok || !res.body) throw new Error("Missing map");
      const body = (await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).json()) as StreetPack;
      if (body.id !== id || !body.roads?.length) throw new Error("Invalid map");
      if (!ctrl.signal.aborted) setPack(body);
    }
    const start = window.setTimeout(
      () =>
        load().catch(() => {
          if (!ctrl.signal.aborted) setFailed(true);
        }),
      0,
    );
    return () => {
      clearTimeout(start);
      ctrl.abort();
    };
  }, [id, attempt]);
  if (!pack || failed)
    return (
      <section className="ca-surface ca-warm">
        <button className="ca-link" onClick={nav.back}>
          <ArrowLeft size={16} />
          {t.city.delhi}
        </button>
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

function Viewer({ id, pack, pins, nav, age, test, fail }: Props & { pack: StreetPack; fail: () => void }) {
  const lang = useWinter((s) => s.lang),
    t = winterCopy(lang);
  const district = DISTRICTS.find((d) => d.id === id)!;
  const localPins = useMemo(() => pins.filter((p) => p.district === id), [pins, id]);
  const first = localPins.find((p) => p.id === nav.screen.placeId);
  const [place, setPlace] = useState(first);
  const [focus, setFocus] = useState(() =>
    first ? streetFocus(pack, localPoint(first.location, pack)) : (gateFocus(pack) ?? streetFocus(pack)),
  );
  const [mode, setMode] = useState<CameraMode>("aerial");
  const [night, setNight] = useState(false);
  // The search sheet is a history entry, so Back closes it and leaves the scene open.
  const picker = nav.screen.panel === "streets";
  const openPicker = () => nav.open("streets");
  // Camera tools start collapsed; the scene, place name and way back stay in view.
  const [tools, setTools] = useState(false);
  const [pin, setPin] = useState<CityPin | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const markerRoot = useRef<HTMLDivElement>(null);
  const markers = useMemo(() => {
    const local = localPins
      .filter((p) => p !== place)
      .map((spot) => ({ spot, point: localPoint(spot.location, pack) }))
      .filter(({ point }) => Math.hypot(point[0] - focus.x, point[1] - focus.z) < 240);
    if (place) local.unshift({ spot: place, point: localPoint(place.location, pack) });
    return local;
  }, [place, localPins, pack, focus]);
  const renderer = useRef<ReturnType<typeof districtRenderer> | null>(null);
  const failRef = useRef(fail);
  const previous = useRef<{ focus: Focus; pose: ReturnType<ReturnType<typeof districtRenderer>["pose"]> } | null>(null);
  useEffect(() => {
    const el = canvas.current!;
    try {
      const buttons = markerRoot.current!.querySelectorAll("button");
      const r = districtRenderer(
        el,
        pack,
        focus,
        night,
        failRef.current,
        markers.map(({ point }, i) => ({ point, element: buttons[i] })),
      );
      renderer.current = r;
      if (previous.current?.focus === focus) r.restore(previous.current.pose);
      else r.move("aerial");
      return () => {
        previous.current = { focus, pose: r.pose() };
        r.dispose();
        renderer.current = null;
      };
    } catch {
      failRef.current();
    }
  }, [pack, focus, night, markers]);

  function choose(f: Focus, spot?: CityPin) {
    setFocus(f);
    setMode("aerial");
    setPlace(spot);
    if (picker) nav.back();
    setPin(null);
  }
  function viewPin(spot: CityPin) {
    choose(streetFocus(pack, localPoint(spot.location, pack)), spot);
  }
  return (
    <section className={"ca-streets" + (night ? " is-night" : "")} lang={lang}>
      <canvas ref={canvas} aria-hidden />
      <div ref={markerRoot}>
        {markers.map(({ spot }) => (
          <button key={spot.id} className="ca-map-marker" aria-label={spot.name} onClick={() => setPin(spot)} hidden>
            {spot.shelter ? <BedDouble size={20} /> : <Building2 size={20} />}
          </button>
        ))}
      </div>
      <div className="ca-street-head ca-surface">
        <div className="ca-street-title">
          <button id="ca-street-back" className="ca-link" onClick={nav.back}>
            <ArrowLeft size={18} />
            {t.city.delhi}
          </button>
          <h1>{place?.name || focus.name || t.city.local}</h1>
        </div>
        <button id="ca-street-search" className="ca-street-search" onClick={openPicker}>
          <Search size={17} aria-hidden />
          {t.city.searchIn(t.districtName(district))}
        </button>
      </div>
      {tools && (
      <div id="ca-scene-tools" className="ca-scene-tools ca-surface">
        <button className="ca-icon" aria-label={night ? t.city.day : t.city.night} onClick={() => setNight(!night)}>
          {night ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <button className="ca-icon" aria-label={t.city.zoomIn} onClick={() => renderer.current?.zoom(0.72)}>
          <Plus size={20} />
        </button>
        <button className="ca-icon" aria-label={t.city.zoomOut} onClick={() => renderer.current?.zoom(1.4)}>
          <Minus size={20} />
        </button>
        <button className="ca-icon" aria-label={t.city.rotate} onClick={() => renderer.current?.rotate(Math.PI / 4)}>
          <RotateCw size={19} />
        </button>
        <button className="ca-icon" aria-label={t.city.reset} onClick={() => renderer.current?.move(mode)}>
          <LocateFixed size={19} />
        </button>
      </div>
      )}
      <div className="ca-scene-bottom">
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
          <button aria-pressed={tools} aria-controls="ca-scene-tools" onClick={() => setTools(!tools)}>
            <SlidersHorizontal size={17} />
            {t.city.tools}
          </button>
        </div>
        <div className="ca-street-info ca-surface">
          <p>{t.city.sceneNote}</p>
          <div className="ca-cold-head">
            <span>© OpenStreetMap · {pack.date}</span>
            <button
              id="ca-street-shelters"
              className="ca-link"
              onClick={() => {
                void useWinter.getState().loadDistrict(id);
                nav.go({ tab: "shelter" });
              }}
            >
              <BedDouble size={15} />
              {t.city.sheltersHere}
              <ChevronRight size={14} />
            </button>
          </div>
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
      {pin && <CityPinCard pin={pin} age={age} test={test} close={() => setPin(null)} show={() => viewPin(pin)} />}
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
