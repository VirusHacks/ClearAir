"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, Box, Building2, ChevronRight, Flame, Languages, MapPinned } from "lucide-react";
import dynamic from "next/dynamic";
import overview from "@/data/delhi-overview.json";
import { COLD_TEXT, winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { OVERVIEW_BOX, districtPath, linePath, project } from "@/lib/cold/overview";
import { districtPoint, forecastAge } from "@/lib/cold/winter-ui";
import { districtReport, publicPins, type CityPin } from "@/lib/cold/city-places";
import type { cityWinterResponse, sheltersResponse } from "@/lib/cold/handler";
import { packFor } from "@/lib/cities/district-packs";
import { useWinter } from "@/store/winter";
import { useGeoPack } from "@/store/geo-pack";
import type { Controls } from "../TripControls";
import { CityPinCard } from "./CityPinCard";
import "./streets.css";

const DistrictView = dynamic(() => import("./DistrictView"), { ssr: false, loading: StreetLoading });
function StreetLoading() {
  const t = winterCopy(useWinter((s) => s.lang));
  return (
    <div className="ca-surface" role="status">
      {t.city.loading}
    </div>
  );
}
type City = Awaited<ReturnType<typeof cityWinterResponse>>;
type Report = Awaited<ReturnType<typeof sheltersResponse>>;
const roads = overview.roads.map((l) => linePath(l as [number, number][])).join("");
const river = overview.river.map((l) => linePath(l as [number, number][])).join("");
const districts = DISTRICTS.map((d) => ({ ...d, path: districtPath(d), at: project(districtPoint(d.id)) }));
const extent = "0 0 " + OVERVIEW_BOX.width + " " + OVERVIEW_BOX.height;

export function CityOverview({ p, nav, unavailable = false }: Controls & { unavailable?: boolean }) {
  const w = useWinter(),
    t = winterCopy(w.lang);
  const [city, setCity] = useState<City | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState("new-delhi");
  const [pin, setPin] = useState<CityPin | null>(null);
  const [showPublic, setPublic] = useState(false);
  const [list, setList] = useState(false);
  const card = useRef<HTMLElement>(null);
  const q = p.fixture ? "?fixture=" + encodeURIComponent(p.fixture) : "";
  useEffect(() => {
    const ctrl = new AbortController();
    const get = async (path: string) => {
      const res = await fetch("/api/winter/" + path + q, { cache: "no-store", signal: ctrl.signal });
      if (!res.ok) throw new Error("Unavailable");
      return res.json();
    };
    const err = () => {
      if (!ctrl.signal.aborted) setFailed(true);
    };
    const start = setTimeout(() => {
      get("city")
        .then((data) => {
          if (!ctrl.signal.aborted) setCity(data);
        })
        .catch(err);
      get("shelters")
        .then((data) => {
          if (!ctrl.signal.aborted) setReport(data);
        })
        .catch(err);
    }, 0);
    return () => {
      clearTimeout(start);
      ctrl.abort();
    };
  }, [q, retry]);
  const now = p.now || city?.generatedAt || "";
  const age = forecastAge(city?.coldIssuedAt, now);
  const pins = useMemo(() => publicPins(report?.shelters ?? [], new Date(report?.fetchedAt ?? new Date())), [report]);
  const summaries = useMemo(
    () =>
      districts.map((d) => ({
        d,
        info: city?.districts.find((i) => i.id === d.id),
        ...districtReport(report?.shelters ?? [], d.id, new Date(city?.generatedAt ?? new Date())),
      })),
    [report, city],
  );
  const current = summaries.find((item) => item.d.id === selected)!;
  const { d, info } = current;
  const old = report?.ageHours != null ? t.oldReport(report.ageHours) : null;
  const test = city?.test?.label ?? report?.test?.label;
  const area = useMemo(() => packFor(selected), [selected]);
  function select(id: string, scroll = false) {
    setSelected(id);
    setList(false);
    if (scroll)
      requestAnimationFrame(() => {
        card.current?.focus({ preventScroll: true });
        card.current?.scrollIntoView({ block: "center" });
      });
  }
  function open(id: string, placeId?: string) {
    setPin(null);
    setSelected(id);
    nav.go({ tab: "explore", district: id, placeId });
  }
  const streets = nav.screen.district;
  if (streets && !unavailable)
    return <DistrictView key={streets} id={streets} pins={pins} nav={nav} age={report?.ageHours ?? null} test={test} />;
  const visible = pins.filter((x) => (showPublic ? !x.shelter : !!x.shelter));
  return (
    <div className="ca-city" lang={w.lang}>
      <div className="ca-cold-head">
        <h1>{t.city.title}</h1>
        <button className="ca-link ca-lang" onClick={() => w.setLang(w.lang === "en" ? "hi" : "en")}>
          <Languages size={16} />
          {t.switchTo}
        </button>
      </div>
      <p className="ca-note">
        {test && test + " · "}
        {age === null ? (city ? COLD_TEXT.level("unknown", w.lang) : t.city.intro) : t.forecastNote(age)}
      </p>
      <div className="ca-city-map">
        <svg viewBox={extent} role="group" aria-label={t.city.title}>
          <defs>
            <clipPath id="city-mask">
              {districts.map((x) => (
                <path key={x.id} d={x.path} />
              ))}
            </clipPath>
          </defs>
          <image
            href="/geo/relief.png"
            width={OVERVIEW_BOX.width}
            height={OVERVIEW_BOX.height}
            opacity=".33"
            preserveAspectRatio="none"
            clipPath="url(#city-mask)"
          />
          {summaries.map(({ d, info, count }) => (
            <path
              key={d.id}
              d={d.path}
              className="ca-district"
              aria-pressed={selected === d.id}
              role="button"
              tabIndex={0}
              aria-label={[
                t.districtName(d),
                age !== null && info?.cold?.minTonightC != null ? t.tonight(info.cold.minTonightC) : "",
                report?.reportedAt ? t.city.shelters(count) : "",
              ]
                .filter(Boolean)
                .join(", ")}
              onClick={() => select(d.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(d.id, true);
                }
              }}
            />
          ))}
          <path d={roads} className="ca-roads" aria-hidden />
          <path d={river} className="ca-river" aria-hidden />
          {visible.map((s) => {
            const at = project(s.location);
            return (
              <circle
                key={s.id}
                cx={at.x}
                cy={at.y}
                r={s.district === selected ? 9 : 5}
                className="ca-pin"
                aria-hidden
                onClick={() => setPin(s)}
              />
            );
          })}
          {summaries.map(({ d, info }) => (
            <text key={d.id} x={d.at.x} y={d.at.y} className="ca-district-label" aria-hidden>
              {age !== null && info?.cold?.minTonightC != null ? Math.round(info.cold.minTonightC) + "°" : "–"}
            </text>
          ))}
        </svg>
        <div className="ca-pin-toggle">
          {[false, true].map((isPublic) => (
            <button
              key={String(isPublic)}
              aria-pressed={showPublic === isPublic}
              onClick={() => setPublic(isPublic)}
              aria-label={isPublic ? t.city.publicMap : t.city.shelterMap}
            >
              {isPublic ? <Building2 size={18} /> : <BedDouble size={18} />}
            </button>
          ))}
        </div>
        <p className="ca-credit">© {t.city.overviewSource}</p>
      </div>
      {failed && (
        <div role="alert" className="ca-note">
          {t.failed}{" "}
          <button
            className="ca-link"
            onClick={() => {
              setFailed(false);
              setRetry((i) => i + 1);
            }}
          >
            {t.retry}
          </button>
        </div>
      )}
      {pin && (
        <CityPinCard
          pin={pin}
          close={() => setPin(null)}
          age={report?.ageHours ?? null}
          test={test}
          show={unavailable ? undefined : () => open(pin.district, pin.id)}
        />
      )}
      <section ref={card} tabIndex={-1} className="ca-surface ca-district-card" aria-live="polite">
        <div className="ca-cold-head">
          <h2>{t.districtName(d)}</h2>
          {age !== null && info?.cold?.minTonightC != null && <strong>{t.tonight(info.cold.minTonightC)}</strong>}
        </div>
        <p className="ca-note">
          {report?.reportedAt ? t.city.shelters(current.count) : failed || report ? t.city.reports : t.loading}
          {current.date && " · " + COLD_TEXT.bedsLastNight(current.used, current.capacity, current.date, w.lang)}
        </p>
        {old && <p className="ca-note">{old}</p>}
        <div className="ca-city-actions">
          {!unavailable && (
            <button className="ca-primary" id="ca-open-streets" onClick={() => open(selected)}>
              <Box size={17} />
              {t.city.open3d}
            </button>
          )}
          <button
            className="ca-chip"
            onClick={() => {
              void w.loadDistrict(selected);
              nav.open("warm");
            }}
          >
            <Flame size={16} />
            {t.city.warmHere}
          </button>
        </div>
        {unavailable && <p className="ca-note">{t.city.noDevice3d}</p>}
        <div className="ca-cold-head">
          <button className="ca-link" aria-expanded={list} onClick={() => setList(!list)}>
            <MapPinned size={16} />
            {t.city.places}
            <ChevronRight size={15} />
          </button>
          {area && !unavailable && (
            <button
              className="ca-link"
              onClick={() => {
                useGeoPack.getState().setPack(area.id);
                nav.go({ tab: "explore", map3d: true });
              }}
            >
              {t.city.routeMap}
              <ChevronRight size={15} />
            </button>
          )}
        </div>
        {list &&
          pins
            .filter((s) => s.district === selected)
            .map((s) => (
              <button key={s.id} className="ca-row" onClick={() => setPin(s)}>
                {s.shelter ? <BedDouble size={17} /> : <Building2 size={17} />}
                {s.name}
              </button>
            ))}
      </section>
      <h2 className="ca-warm-head">{t.city.list}</h2>
      <ul className="ca-district-list">
        {summaries.map(({ d, info, count }) => (
          <li key={d.id}>
            <button className="ca-row" aria-pressed={selected === d.id} onClick={() => select(d.id, true)}>
              <span className="flex-1">{t.districtName(d)}</span>
              <span className="ca-note">
                {age !== null && info?.cold?.minTonightC != null ? Math.round(info.cold.minTonightC) + "°" : "–"}
                {report?.reportedAt && " · " + t.city.shelters(count)}
              </span>
              <ChevronRight size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
