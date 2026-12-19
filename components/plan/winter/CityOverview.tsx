"use client";

import { useEffect, useMemo, useState } from "react";
import { BedDouble, Box, Flame, Navigation, Phone, X } from "lucide-react";
import overview from "@/data/delhi-overview.json";
import { winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { OVERVIEW_BOX, districtPath, linePath, project } from "@/lib/cold/overview";
import { directions, districtPoint } from "@/lib/cold/winter-ui";
import { packFor } from "@/lib/cities/district-packs";
import { useWinter } from "@/store/winter";
import { useGeoPack } from "@/store/geo-pack";
import type { Controls } from "../TripControls";

interface CityDistrict {
  id: string;
  name: string;
  cold: { level: string; minTonightC: number | null; feelsLikeC: number | null } | null;
  levelText: { en: string; hi: string };
  shelters: number;
  capacity: number;
  usedLastNight: number;
}
interface Pin {
  nsid: number;
  name: string;
  location: { lat: number; lon: number } | null;
  lastNightText: { en: string; hi: string };
}

const roads = overview.roads.map((l) => linePath(l as [number, number][])).join("");
const river = overview.river.map((l) => linePath(l as [number, number][])).join("");

/**
 * All of Delhi at a glance, without WebGL: each district's cold tonight and
 * its night shelters. Tap a district for its summary, its warm places, or 3D.
 */
export function CityOverview({ p, nav, unavailable = false }: Controls & { unavailable?: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const [city, setCity] = useState<CityDistrict[] | null>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [pin, setPin] = useState<Pin | null>(null);
  const q = p.fixture ? `?fixture=${encodeURIComponent(p.fixture)}` : "";

  useEffect(() => {
    let live = true;
    Promise.all([fetch(`/api/winter/city${q}`), fetch(`/api/winter/shelters${q}`)])
      .then(async ([c, s]) => {
        if (!c.ok) throw new Error("city");
        const body = (await c.json()) as { districts: CityDistrict[] };
        const list = s.ok ? ((await s.json()) as { shelters: Pin[] }).shelters.filter((x) => x.location) : [];
        if (live) {
          setCity(body.districts);
          setPins(list);
        }
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [q]);

  const byId = useMemo(() => new Map((city ?? []).map((d) => [d.id, d])), [city]);
  const sel = selected ? byId.get(selected) : null;
  const selDistrict = selected ? DISTRICTS.find((d) => d.id === selected) : null;
  const pack = selected ? packFor(selected) : null;

  return (
    <div className="ca-city" lang={w.lang === "hi" ? "hi" : "en"}>
      <h1>{t.city.title}</h1>
      <p className="ca-note">{t.city.intro}</p>
      <div className="ca-city-map">
        <svg viewBox={`0 0 ${OVERVIEW_BOX.width} ${OVERVIEW_BOX.height}`} role="group" aria-label={t.city.title}>
          {DISTRICTS.map((d) => {
            const info = byId.get(d.id);
            const label = `${t.districtName(d)}${info?.cold?.minTonightC != null ? `, ${t.tonight(info.cold.minTonightC)}` : ""}, ${t.city.shelters(info?.shelters ?? 0)}`;
            return (
              <path
                key={d.id}
                d={districtPath(d)}
                className="ca-district"
                aria-pressed={selected === d.id}
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={() => setSelected(d.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(d.id))}
              />
            );
          })}
          <path d={roads} className="ca-roads" aria-hidden />
          <path d={river} className="ca-river" aria-hidden />
          {pins.map((s) => {
            const at = project(s.location!);
            return <circle key={s.nsid} cx={at.x} cy={at.y} r={7} className="ca-pin" aria-hidden onClick={() => setPin(s)} />;
          })}
          {DISTRICTS.map((d) => {
            const at = project(districtPoint(d.id));
            const min = byId.get(d.id)?.cold?.minTonightC;
            return (
              <text key={d.id} x={at.x} y={at.y} className="ca-district-label" aria-hidden>
                {min != null ? `${Math.round(min)}°` : "–"}
              </text>
            );
          })}
        </svg>
        <p className="ca-credit">{overview.attribution}</p>
      </div>

      {failed && <p role="alert" className="ca-note">{t.failed}</p>}

      {pin && (
        <div className="ca-surface ca-popup" role="dialog" aria-label={pin.name}>
          <button className="ca-icon" aria-label={t.city.close} onClick={() => setPin(null)}><X size={18} /></button>
          <p className="ca-place-name"><BedDouble size={17} aria-hidden />{pin.name}</p>
          <p className="ca-place-beds">{pin.lastNightText[w.lang]}</p>
          <div className="ca-place-actions">
            <a className="ca-primary" href="tel:14461"><Phone size={16} />{t.call("14461")}</a>
            {directions(pin.location) && <a className="ca-chip" href={directions(pin.location)!} target="_blank" rel="noopener noreferrer"><Navigation size={16} />{t.directions}</a>}
          </div>
        </div>
      )}

      {sel && selDistrict && (
        <section className="ca-surface ca-district-card" aria-live="polite">
          <h2>{t.districtName(selDistrict)}</h2>
          <p className="ca-cold-title">{sel.levelText[w.lang]}</p>
          <p className="ca-cold-numbers">
            {sel.cold?.minTonightC != null && <strong>{t.tonight(sel.cold.minTonightC)}</strong>}
            <span>{t.city.shelters(sel.shelters)}</span>
          </p>
          {sel.capacity > 0 && <p className="ca-note">{t.city.beds(sel.usedLastNight, sel.capacity)}</p>}
          <div className="ca-cold-actions">
            <button className="ca-primary" onClick={() => { void w.loadDistrict(sel.id); nav.open("warm"); }}><Flame size={18} />{t.city.warmHere}</button>
            {unavailable ? (
              <p className="ca-note">{t.city.noDevice3d}</p>
            ) : pack ? (
              <button className="ca-chip" onClick={() => { useGeoPack.getState().setPack(pack.id); nav.go({ tab: "explore", map3d: true }); }}><Box size={18} />{t.city.open3d}</button>
            ) : (
              <p className="ca-note">{t.city.no3d}</p>
            )}
          </div>
        </section>
      )}

      <h2 className="ca-warm-head">{t.city.list}</h2>
      <ul className="ca-district-list">
        {DISTRICTS.map((d) => {
          const info = byId.get(d.id);
          return (
            <li key={d.id}>
              <button className="ca-row" aria-pressed={selected === d.id} onClick={() => setSelected(d.id)}>
                <span className="flex-1">{t.districtName(d)}</span>
                <span className="ca-note">{info?.cold?.minTonightC != null ? `${Math.round(info.cold.minTonightC)}°` : "–"} · {t.city.shelters(info?.shelters ?? 0)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
