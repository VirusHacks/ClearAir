"use client";

import { placeTitle } from "@/lib/plan/place-names";
import { useEffect, useMemo, useRef } from "react";
import { BedDouble, ChevronDown, MapPinCheck, Navigation2, X } from "lucide-react";
import type { CityPin } from "@/lib/cold/city-places";
import type { Lang } from "@/lib/cold/copy";
import { winterCopy } from "@/lib/cold/copy";
import { districtAt } from "@/lib/cold/districts";
import { discoveryRows, distanceLabel, nearby, placeLabel, relativeDirection, type ExploreFilter, type NearbyRow } from "@/lib/cold/journey";
import { layersAdvice } from "@/lib/cold/level";
import { forecastAge } from "@/lib/cold/winter-ui";
import { aqiCategoryLabel } from "@/lib/aqi";
import { MASK_MIN_AQI } from "@/lib/plan/config";
import { pointAir } from "@/lib/plan/point";
import type { GeoPoint } from "@/types/api";
import type { LiveSnapshot } from "@/types/live";
import { PlaceIcon, PlaceReading, type Forecasts } from "../Journey";
import { chooseMainAction } from "./main-action";

export type SheetSnap = "peek" | "half" | "full";

const FILTERS = [
  ["explore", "Explore", "घूमें"],
  ["parks", "Parks", "पार्क"],
  ["sights", "Sights", "स्थल"],
  ["transit", "Transit", "यातायात"],
  ["shelters", "Shelters", "आश्रय"],
] as const;

type Props = {
  snap: SheetSnap;
  setSnap: (next: SheetSnap) => void;
  title: string;
  districtLabel: string;
  onOpenDistricts?: () => void;
  view: { point: GeoPoint; heading: number };
  pins: CityPin[];
  selectedPlace: CityPin | null;
  goal: CityPin | null;
  filter: ExploreFilter;
  setFilter: (next: ExploreFilter) => void;
  night: boolean;
  forecasts?: Forecasts;
  snapshot: LiveSnapshot | null;
  now: Date;
  lang: Lang;
  test?: string;
  onVisit: (spot: CityPin) => void;
  onInspect: (spot: CityPin) => void;
  onClearGoal: () => void;
  onOpenShelters: () => void;
};

/**
 * Pull-up sheet on phones (peek / half / full) and 360px left panel on desktop.
 * Supports drag on the handle, tap on the handle, keyboard navigation, and
 * Escape + Back dismissal from full height with focus containment.
 */
export function MapSheet({
  snap,
  setSnap,
  title,
  districtLabel,
  onOpenDistricts,
  view,
  pins,
  selectedPlace,
  goal,
  filter,
  setFilter,
  night,
  forecasts,
  snapshot,
  now,
  lang,
  test,
  onVisit,
  onInspect,
  onClearGoal,
  onOpenShelters,
}: Props) {
  const t = winterCopy(lang);
  const hi = lang === "hi";
  const sheetRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const dragStartY = useRef<number | null>(null);
  const dragged = useRef(false);
  const historyPushed = useRef(false);

  // Full height: Escape and Back collapse back to peek; focus moves inside and returns to handle on close.
  useEffect(() => {
    if (snap !== "full") {
      if (historyPushed.current) {
        historyPushed.current = false;
      }
      return;
    }
    sheetRef.current?.focus({ preventScroll: true });
    window.history.pushState({ ...(window.history.state ?? {}), clearairMapSheetFull: true }, "");
    historyPushed.current = true;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (historyPushed.current) {
          historyPushed.current = false;
          window.history.back();
        }
        setSnap("peek");
        requestAnimationFrame(() => handleRef.current?.focus());
      }
    };
    const onPop = () => {
      historyPushed.current = false;
      setSnap("peek");
      requestAnimationFrame(() => handleRef.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
    };
  }, [snap, setSnap]);

  const fresh = forecastAge(forecasts?.coldIssuedAt, now.toISOString()) !== null;
  const district = districtAt(view.point).id;
  const feels = fresh ? (forecasts?.districts.find((d) => d.id === district)?.cold?.feelsLikeC ?? null) : null;
  const { aqi } = pointAir(view.point, snapshot, now);
  const needsLayers = layersAdvice(feels);
  const needsMask = aqi !== null && aqi >= MASK_MIN_AQI;

  const summary =
    needsLayers && needsMask
      ? hi
        ? "जैकेट पहनें और मास्क रखें"
        : "Wear a jacket and pack a mask"
      : needsLayers
        ? hi
          ? "गर्म जैकेट पहनें"
          : "Wear a jacket"
        : needsMask
          ? hi
            ? "बाहर जाते समय मास्क रखें"
            : "Pack a mask"
          : aqi !== null
            ? `${hi ? "वायु गुणवत्ता" : "Air quality"} · ${aqiCategoryLabel(aqi, lang)}`
            : hi
              ? "आसपास की जगहें देखें"
              : "Explore places nearby";

  const activePlace = goal ?? selectedPlace;
  const actionKind = chooseMainAction({
    hasSelectedPlace: Boolean(activePlace),
    night,
    feels,
  });

  const actionLabel =
    actionKind === "details"
      ? hi
        ? "विवरण देखें"
        : "See details"
      : actionKind === "shelter"
        ? t.entry.find
        : hi
          ? "आसपास देखें"
          : "Explore nearby";

  function onMainAction() {
    if (actionKind === "details" && activePlace) onInspect(activePlace);
    else if (actionKind === "shelter") onOpenShelters();
    else setSnap(snap === "peek" ? "half" : "peek");
  }

  function cycleSnap() {
    setSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "peek");
  }

  const rows = useMemo(() => nearby(view.point, pins), [view.point, pins]);
  const targetRow = goal ? rows.find((r) => r.spot.id === goal.id) : undefined;
  const choices = useMemo(() => discoveryRows(rows, filter), [rows, filter]);
  const direction = (r: NearbyRow) => `${distanceLabel(r.metres)} ${relativeDirection(r.bearing, view.heading, lang)}`;

  function renderCard(row: NearbyRow) {
    const { spot, metres, bearing } = row;
    const here = metres <= 35;
    const label = here ? (hi ? "नक्शे पर यहाँ" : "In view") : direction(row);
    return (
      <button
        key={spot.id}
        type="button"
        className="ca-discover ca-surface"
        data-kind={spot.kind ?? "shelter"}
        onClick={() => {
          if (snap === "full") setSnap("half");
          if (here || spot.id === goal?.id) onInspect(spot);
          else onVisit(spot);
        }}
      >
        <span>
          <PlaceIcon spot={spot} />
          {placeLabel(spot, lang)} · {label}
          {here ? (
            <MapPinCheck size={14} aria-hidden />
          ) : (
            <Navigation2 size={13} aria-hidden style={{ transform: `rotate(${bearing - view.heading}deg)` }} />
          )}
        </span>
        <strong>{placeTitle(spot.name, lang)}</strong>
        <PlaceReading spot={spot} snapshot={snapshot} now={now} lang={lang} />
      </button>
    );
  }

  return (
    <section
      ref={sheetRef}
      className={`ca-map-sheet ca-surface is-${snap}`}
      role={snap === "full" ? "dialog" : "region"}
      aria-modal={snap === "full" ? true : undefined}
      aria-labelledby="ca-map-sheet-title"
      tabIndex={snap === "full" ? -1 : undefined}
    >
      <button
        ref={handleRef}
        type="button"
        className="ca-sheet-handle"
        aria-expanded={snap !== "peek"}
        aria-label={
          snap === "peek"
            ? hi
              ? "आसपास की सूची खोलें"
              : "Expand nearby places"
            : snap === "half"
              ? hi
                ? "पूरी सूची खोलें"
                : "Expand full sheet"
              : hi
                ? "सूची बंद करें"
                : "Collapse sheet"
        }
        onPointerDown={(e) => {
          dragStartY.current = e.clientY;
          dragged.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragStartY.current === null) return;
          if (Math.abs(e.clientY - dragStartY.current) > 20) dragged.current = true;
        }}
        onPointerUp={(e) => {
          if (dragStartY.current === null) return;
          const dy = e.clientY - dragStartY.current;
          dragStartY.current = null;
          if (Math.abs(dy) > 28) {
            if (dy < 0) setSnap(snap === "peek" ? "half" : "full");
            else setSnap(snap === "full" ? "half" : "peek");
          }
        }}
        onPointerCancel={() => {
          dragStartY.current = null;
        }}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          cycleSnap();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setSnap(snap === "peek" ? "half" : "full");
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setSnap(snap === "full" ? "half" : "peek");
          }
        }}
      >
        <span className="ca-sheet-pill" aria-hidden />
      </button>

      <div className="ca-sheet-head">
        <div className="ca-sheet-title-row">
          <div className="ca-sheet-heading">
            <h1 id="ca-map-sheet-title">{title}</h1>
            <p className="ca-sheet-summary">{summary}</p>
          </div>
          {onOpenDistricts && (
            <button
              id="ca-street-district"
              type="button"
              className="ca-district-switch"
              onClick={onOpenDistricts}
              aria-label={`${districtLabel}, ${t.city.switchDistrict}`}
            >
              <span>{districtLabel}</span>
              <ChevronDown size={16} aria-hidden />
            </button>
          )}
        </div>
        <button type="button" className="ca-primary ca-sheet-main-btn" onClick={onMainAction}>
          {actionLabel}
        </button>
      </div>

      {snap !== "peek" && (
        <div className="ca-sheet-body">
          {targetRow && (
            <div className="ca-sheet-direction">
              <Navigation2
                size={15}
                aria-hidden
                style={{ transform: `rotate(${targetRow.bearing - view.heading}deg)` }}
              />
              <span className="flex-1">
                <strong>{placeTitle(targetRow.spot.name, lang)}</strong> · {direction(targetRow)}
              </span>
              <button
                type="button"
                className="ca-icon"
                aria-label={hi ? "यात्रा रोकें" : "Stop preview"}
                onClick={onClearGoal}
              >
                <X size={16} />
              </button>
            </div>
          )}

          <div className="ca-categories" role="group" aria-label={hi ? "श्रेणियाँ" : "Categories"}>
            {FILTERS.map(([id, en, hindi]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => {
                  if (filter !== id) {
                    onClearGoal();
                    setFilter(id);
                  }
                }}
              >
                {hi ? hindi : en}
              </button>
            ))}
          </div>

          {test && <p className="ca-note">{test}</p>}

          {filter === "shelters" && (
            <button id="ca-street-shelters" type="button" className="ca-chip ca-sheet-shelters-btn" onClick={onOpenShelters}>
              <BedDouble size={16} aria-hidden />
              {hi ? "ज़िले के रैन बसेरे" : "District shelter reports"}
            </button>
          )}

          <div className="ca-places-list">
            {choices.length ? (
              choices.slice(0, 18).map((r) => renderCard(r))
            ) : (
              <p className="ca-note">{hi ? "कोई स्थान नहीं मिला" : "No mapped places in this category"}</p>
            )}
          </div>

          {filter === "explore" && (
            <>
              <h2 className="ca-sheet-subhead">{hi ? "आसपास की सेवाएँ" : "Nearby services"}</h2>
              <div className="ca-places-list">
                {rows
                  .filter((r) => r.spot.kind === "hospital" || r.spot.shelter)
                  .slice(0, 5)
                  .map((r) => renderCard(r))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
