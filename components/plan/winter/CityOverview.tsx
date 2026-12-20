"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, Box, Building2, ChevronDown, ChevronRight, Languages, Search, SlidersHorizontal, X } from "lucide-react";
import dynamic from "next/dynamic";
import overview from "@/data/delhi-overview.json";
import { COLD_TEXT, winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { OVERVIEW_BOX, districtPath, linePath, project } from "@/lib/cold/overview";
import { districtPoint, forecastAge } from "@/lib/cold/winter-ui";
import { districtReport, landmarks, publicPins, type CityPin } from "@/lib/cold/city-places";
import type { cityWinterResponse, sheltersResponse } from "@/lib/cold/handler";
import { PACKS } from "@/lib/cities/district-packs";
import { mapSearch, overviewDistrict } from "@/lib/cold/entry";
import { Sheet } from "../Sheet";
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
  const selected = overviewDistrict(nav.screen.overview ?? nav.screen.district);
  const [pin, setPin] = useState<CityPin | null>(null);
  // Keep dense place markers out of the way until requested. Search always covers every layer.
  const [layers, setLayers] = useState({ cold: true, shelters: false, places: false });
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState(false);
  const [switcher, setSwitcher] = useState<string>();
  const [selection, setSelection] = useState(0);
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
    const refresh = () => {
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
    };
    const start = setTimeout(refresh, 0);
    const interval = setInterval(refresh, 15 * 60_000);
    return () => {
      clearInterval(interval);
      clearTimeout(start);
      ctrl.abort();
    };
  }, [q, retry]);
  const now = p.now || city?.generatedAt || "";
  const age = forecastAge(city?.coldIssuedAt, now);
  const pins = useMemo(() => [...(unavailable ? [] : landmarks), ...publicPins(report?.shelters ?? [], new Date(report?.fetchedAt ?? new Date()))], [report, unavailable]);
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
  const results = mapSearch(query, pins);
  function select(id: string, scroll = false) {
    nav.go({ tab: "explore", overview: id }, true);
    setQuery("");
    if (scroll)
      requestAnimationFrame(() => {
        card.current?.focus({ preventScroll: true });
        card.current?.scrollIntoView({ block: "center" });
      });
  }
  function open(id: string, placeId?: string) {
    setPin(null);
    nav.go({ tab: "explore", district: id, placeId });
  }
  function chooseResult(result: (typeof results)[number]) {
    if (result.kind === "district") return select(result.id, true);
    const spot = pins.find((x) => x.id === result.id);
    if (spot) {
      select(spot.district);
      setPin(spot);
    }
  }
  const low = (c?: { minTonightC: number | null } | null) =>
    age !== null && c?.minTonightC != null ? Math.round(c.minTonightC) + "°" : "–";
  const streets = nav.screen.district;
  if (streets && !unavailable)
    return <DistrictView key={streets} id={streets} pins={pins} forecasts={city} nav={nav} age={report?.ageHours ?? null} test={test} />;
  // With WebGL, the Map tab is the district's living 3D street scene; the flat map is the fallback.
  if (!unavailable) {
    // The street pack loads independently of the daily shelter report.
    const pick = (id: string, placeId?: string) => {
      setSwitcher(undefined);
      setSelection(n => n + 1);
      setQuery("");
      nav.go({ tab: "explore", overview: id, placeId }, true);
    };
    return (
      <>
        <DistrictView
          key={selection + ":" + selected + ":" + (nav.screen.placeId ?? "")}
          id={selected}
          pins={pins}
          forecasts={city}
          nav={nav}
          age={report?.ageHours ?? null}
          test={test}
          root={{ low: (id) => age === null ? null : city?.districts.find(d => d.id === id)?.cold?.minTonightC ?? null, openDistricts: setSwitcher }}
        />
        {switcher && (
          <Sheet title={t.city.districtsTitle} close={() => setSwitcher(undefined)}>
            <div className="ca-warm" lang={w.lang}>
              <p className="ca-note">
                {test && test + " · "}
                {age === null ? (city || failed ? COLD_TEXT.level("unknown", w.lang) : t.loading) : t.forecastNote(age)}
              </p>
              <label className="ca-search">
                <Search size={16} aria-hidden />
                <input
                  id="ca-map-query"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.city.searchMap}
                  aria-label={t.city.searchMap}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.key !== "Enter" || !results[0]) return;
                    event.preventDefault();
                    const r = results[0];
                    if (r.kind === "district") pick(r.id);
                    else pick(r.district, r.id);
                  }}
                  autoComplete="off"
                />
              </label>
              <ul className="ca-district-list">
                {query.trim()
                  ? results.map((r) => {
                      const dd = r.kind === "district" ? DISTRICTS.find((x) => x.id === r.id)! : null;
                      const spot = r.kind === "place" ? pins.find((x) => x.id === r.id) : undefined;
                      return (
                        <li key={r.kind + r.id}>
                          <button className="ca-row" onClick={() => (r.kind === "district" ? pick(r.id) : pick(r.district, r.id))}>
                            {dd ? <Box size={17} /> : spot?.shelter ? <BedDouble size={17} /> : <Building2 size={17} />}
                            <span className="flex-1">{dd ? t.districtName(dd) : r.kind === "place" ? r.name : ""}</span>
                            <ChevronRight size={15} />
                          </button>
                        </li>
                      );
                    })
                  : summaries.map(({ d: item, info: i, count }) => (
                      <li key={item.id}>
                        <button className="ca-row" aria-pressed={switcher === item.id} onClick={() => pick(item.id)}>
                          <span className="flex-1">{t.districtName(item)}</span>
                          <span className="ca-note">
                            {low(i?.cold)}
                            {report?.reportedAt && " · " + t.city.shelters(count)}
                          </span>
                          <ChevronRight size={15} />
                        </button>
                      </li>
                    ))}
                {query.trim() && !results.length && (
                  <li role="status" className="ca-note p-2">
                    {t.city.noMatches}
                  </li>
                )}
              </ul>
              {old && <p className="ca-note">{old}</p>}
              <button className="ca-link ca-lang" onClick={() => w.setLang(w.lang === "en" ? "hi" : "en")}>
                <Languages size={16} />
                {t.switchTo}
              </button>
            </div>
          </Sheet>
        )}
      </>
    );
  }
  const visible = pins.filter((x) => (x.shelter ? layers.shelters : layers.places));
  function sheltersHere(id: string) {
    void w.loadDistrict(id);
    nav.go({ tab: "shelter" });
  }
  return (
    <div className="ca-city" lang={w.lang}>
      <div className="ca-cold-head">
        <h1>{t.city.mapTitle}</h1>
        <div className="flex items-center gap-1">
          <button className="ca-link ca-lang" onClick={() => w.setLang(w.lang === "en" ? "hi" : "en")} aria-label={t.switchTo}>
            <Languages size={16} />
            {t.switchTo}
          </button>
          {!unavailable && (
            <button id="ca-map-options" className="ca-link" onClick={() => setOptions(true)}>
              <SlidersHorizontal size={16} />
              {t.city.options}
            </button>
          )}
        </div>
      </div>
      <p className="ca-note">
        {test && test + " · "}
        {age === null ? (city || failed ? COLD_TEXT.level("unknown", w.lang) : t.loading) : t.forecastNote(age)}
      </p>
      <div className="ca-map-search">
        <label className="ca-search">
          <Search size={16} aria-hidden />
          <input
            id="ca-map-query"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.city.searchMap}
            aria-label={t.city.searchMap}
            aria-controls={query.trim() ? "ca-map-results" : undefined}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                event.preventDefault();
                setQuery("");
              }
              if (event.key === "Enter" && results[0]) {
                event.preventDefault();
                chooseResult(results[0]);
              }
            }}
            autoComplete="off"
          />
          {query && (
            <button className="ca-icon" aria-label={t.entry.clear} onClick={() => setQuery("")}>
              <X size={16} />
            </button>
          )}
        </label>
        {query.trim() && (
          <ul id="ca-map-results" className="ca-map-results ca-surface">
            {results.map((r) => {
              const d = r.kind === "district" ? DISTRICTS.find((x) => x.id === r.id)! : null;
              const spot = r.kind === "place" ? pins.find((x) => x.id === r.id) : undefined;
              return (
                <li key={r.kind + r.id}>
                  <button className="ca-row" onClick={() => chooseResult(r)}>
                    {d ? <Box size={17} /> : spot?.shelter ? <BedDouble size={17} /> : <Building2 size={17} />}
                    <span className="flex-1">{d ? t.districtName(d) : r.kind === "place" ? r.name : ""}</span>
                    {r.kind === "place" && (
                      <span className="ca-note">
                        {t.districtName(DISTRICTS.find((x) => x.id === r.district) ?? { id: r.district, name: r.district })}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {!results.length && (
              <li role="status" className="ca-note p-2">
                {t.city.noMatches}
              </li>
            )}
          </ul>
        )}
      </div>
      <section className="ca-map-plot" aria-label={t.city.mapTitle}>
        <div className="ca-city-map">
          <svg viewBox={extent} role="group" aria-label={t.city.mapTitle}>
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
                  className={"ca-pin" + (s.shelter ? "" : " is-public")}
                  aria-hidden
                  onClick={() => {
                    select(s.district);
                    setPin(s);
                  }}
                />
              );
            })}
            {layers.cold &&
              summaries.map(({ d, info }) => (
                <text key={d.id} x={d.at.x} y={d.at.y} className="ca-district-label" aria-hidden>
                  {low(info?.cold)}
                </text>
              ))}
          </svg>
          <p className="ca-credit">© {t.city.overviewSource}</p>
        </div>
        <div className="ca-layers" role="group" aria-label={t.city.layers}>
          {(
            [
              ["cold", t.city.coldLayer],
              ["shelters", t.city.shelterLayer],
              ["places", t.city.publicLayer],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className="ca-chip"
              aria-pressed={layers[key]}
              onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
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
        {unavailable ? (
          <p className="ca-note mt-2">{t.city.noDevice3d}</p>
        ) : (
          <button className="ca-primary mt-3 w-full" id="ca-open-streets" onClick={() => open(selected)}>
            <Box size={17} />
            {t.city.open3d}
          </button>
        )}
        <button id="ca-district-shelters" className="ca-row mt-1" onClick={() => sheltersHere(selected)}>
          <BedDouble size={17} />
          {t.city.sheltersHere}
          <ChevronRight className="ml-auto" size={15} />
        </button>
      </section>
      <details className="ca-map-directory">
        <summary>
          {t.city.list}
          <ChevronDown size={18} />
        </summary>
        <ul className="ca-district-list">
          {summaries.map(({ d, info, count }) => (
            <li key={d.id}>
              <button className="ca-row" aria-pressed={selected === d.id} onClick={() => select(d.id, true)}>
                <span className="flex-1">{t.districtName(d)}</span>
                <span className="ca-note">
                  {low(info?.cold)}
                  {report?.reportedAt && " · " + t.city.shelters(count)}
                </span>
                <ChevronRight size={15} />
              </button>
            </li>
          ))}
        </ul>
      </details>
      {options && (
        <Sheet title={t.city.options} close={() => setOptions(false)}>
          <h3>{t.city.pilotMaps}</h3>
          <p className="ca-note mb-2">{t.city.pilotHint}</p>
          {PACKS.map((pack) => {
            const district = DISTRICTS.find((x) => x.id === pack.id);
            return (
              <button
                key={pack.id}
                className="ca-row w-full"
                onClick={() => {
                  setOptions(false);
                  useGeoPack.getState().setPack(pack.id);
                  nav.go({ tab: "explore", map3d: true });
                }}
              >
                <Box size={17} />
                {district ? t.districtName(district) : t.city.tripPilot}
                <ChevronRight className="ml-auto" size={15} />
              </button>
            );
          })}
        </Sheet>
      )}
    </div>
  );
}
