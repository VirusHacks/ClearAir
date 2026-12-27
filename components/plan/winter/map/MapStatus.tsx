"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, ShieldAlert, Thermometer, X } from "lucide-react";
import type { Lang } from "@/lib/cold/copy";
import { districtAt } from "@/lib/cold/districts";
import { distanceLabel } from "@/lib/cold/journey";
import { layersAdvice } from "@/lib/cold/level";
import { cityVisibility } from "@/lib/cold/place-weather";
import { forecastAge } from "@/lib/cold/winter-ui";
import { aqiCategoryLabel, getAqiColor } from "@/lib/aqi";
import { MASK_MIN_AQI } from "@/lib/plan/config";
import { pointAir } from "@/lib/plan/point";
import type { GeoPoint } from "@/types/api";
import type { LiveSnapshot } from "@/types/live";
import type { Forecasts } from "../Journey";

type Props = {
  point: GeoPoint;
  forecasts?: Forecasts;
  snapshot: LiveSnapshot | null;
  now: Date;
  lang: Lang;
  test?: string;
};

/**
 * Compact air + cold status button. Tap opens clothing, mask, visibility,
 * nearest station and reading age. Never shows "AQI –".
 */
export function MapStatus({ point, forecasts, snapshot, now, lang, test }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const hi = lang === "hi";

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const air = pointAir(point, snapshot, now);
  const { aqi } = air;
  const station = air.stations[0] ?? null;
  const fresh = forecastAge(forecasts?.coldIssuedAt, now.toISOString()) !== null;
  const district = districtAt(point).id;
  const feels = fresh ? (forecasts?.districts.find((d) => d.id === district)?.cold?.feelsLikeC ?? null) : null;
  const visibility = cityVisibility(snapshot, now);
  const needsLayers = layersAdvice(feels);
  const needsMask = aqi !== null && aqi >= MASK_MIN_AQI;

  return (
    <div className="ca-map-status-wrap">
      <button
        ref={trigger}
        type="button"
        className="ca-map-status ca-surface"
        aria-expanded={open}
        aria-controls={open ? "ca-map-status-detail" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {test && <span className="ca-map-status-test">{test}</span>}
        <span className="ca-map-status-air">
          {aqi !== null ? (
            <>
              <i className="ca-aqi-dot" style={{ background: getAqiColor(aqi) }} aria-hidden />
              <strong>
                AQI {aqi}, {aqiCategoryLabel(aqi, lang)}
              </strong>
            </>
          ) : (
            <strong>{hi ? "स्थानीय AQI उपलब्ध नहीं" : "Local AQI unavailable"}</strong>
          )}
        </span>
        {feels !== null && (
          <span className="ca-map-status-cold">
            {hi ? `महसूस ${Math.round(feels)}°C` : `Feels like ${Math.round(feels)}°C`}
          </span>
        )}
      </button>
      {open && (
        <div id="ca-map-status-detail" className="ca-map-popover ca-surface" role="region" aria-label={hi ? "वायु और मौसम विवरण" : "Air and weather details"}>
          <div className="ca-cold-head">
            <strong>{hi ? "अभी की स्थिति" : "Right now"}</strong>
            <button
              type="button"
              className="ca-icon"
              aria-label={hi ? "बंद करें" : "Close"}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <X size={17} />
            </button>
          </div>
          {test && <p className="ca-note">{test}</p>}
          {needsLayers && (
            <p className="ca-status-line">
              <Thermometer size={15} aria-hidden />
              <span>{hi ? "गर्म जैकेट और परतें पहनें" : "Wear a jacket and warm layers"}</span>
            </p>
          )}
          {needsMask && (
            <p className="ca-status-line">
              <ShieldAlert size={15} aria-hidden />
              <span>{hi ? "बाहर निकलते समय N95 मास्क रखें" : "Pack an N95 mask outdoors"}</span>
            </p>
          )}
          {visibility !== null && (
            <p className="ca-status-line">
              <Eye size={15} aria-hidden />
              <span>
                {hi ? "शहर में दृश्यता" : "City visibility"} · {distanceLabel(visibility)}
              </span>
            </p>
          )}
          <p className="ca-note">
            {station
              ? `${hi ? "नज़दीकी स्टेशन" : "Station"} · ${station.name} · ${distanceLabel(station.distanceKm * 1000)} · ${Math.round(station.ageMin)} ${hi ? "मिनट पहले" : "min ago"}`
              : hi
                ? "हाल की स्थानीय स्टेशन रीडिंग उपलब्ध नहीं है।"
                : "No recent local station reading available."}
          </p>
        </div>
      )}
    </div>
  );
}
