"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronLeft,
  ChevronRight,
  CloudHail,
  CloudRain,
  CloudSun,
  Compass,
  LocateFixed,
  Maximize2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Snowflake,
  Sun,
  View,
  Wind,
  X,
} from "lucide-react";
import type { Lang } from "@/lib/cold/copy";
import { winterCopy } from "@/lib/cold/copy";
import type { CameraMode } from "@/components/world/district/renderer";
import type { WeatherKind } from "@/components/world/district/weather";

export type WeatherMode = "live" | Exclude<WeatherKind, "clear">;
export type Steer = { f?: number; r?: number; turn?: number };

const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compassPoint = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

function HoldButton({ label, steer, next, children }: { label: string; steer: (s: Steer) => void; next: Steer; children: ReactNode }) {
  const halt = () => steer({ f: 0, r: 0, turn: 0 });
  return (
    <button
      type="button"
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

type Props = {
  lang: Lang;
  mode: CameraMode;
  setMode: (next: CameraMode) => void;
  night: boolean;
  toggleNight: () => void;
  moving: boolean;
  toggleMoving: () => void;
  weatherMode: WeatherMode;
  setWeatherMode: (next: WeatherMode) => void;
  liveWeather: { kind: WeatherKind; windFrom: number; windSpeed: number } | null | undefined;
  showWind: boolean;
  setShowWind: (next: boolean) => void;
  steer: (s: Steer) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFaceNorth: () => void;
  onRotate: () => void;
  onReset: () => void;
  onHideControls: () => void;
  packDate: string;
};

/**
 * View menu: Aerial/Street first, then day/night, weather, wind, camera tools,
 * hold-to-move pad (for users who can't drag), Pause (`#ca-motion`), and
 * illustrative haze/building notes + map date.
 */
export function ViewMenu({
  lang,
  mode,
  setMode,
  night,
  toggleNight,
  moving,
  toggleMoving,
  weatherMode,
  setWeatherMode,
  liveWeather,
  showWind,
  setShowWind,
  steer,
  onZoomIn,
  onZoomOut,
  onFaceNorth,
  onRotate,
  onReset,
  onHideControls,
  packDate,
}: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const t = winterCopy(lang);
  const hi = lang === "hi";
  const windKmh = liveWeather ? Math.round(liveWeather.windSpeed * 3.6) : null;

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

  return (
    <div className="ca-view-menu-wrap">
      <button
        ref={trigger}
        type="button"
        className="ca-view-btn ca-surface"
        aria-expanded={open}
        aria-controls={open ? "ca-view-menu" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontal size={17} aria-hidden />
        <span>{hi ? "दृश्य" : "View"}</span>
      </button>
      {open && (
        <div id="ca-view-menu" className="ca-view-menu ca-surface" role="region" aria-label={hi ? "दृश्य विकल्प" : "View options"}>
          <div className="ca-cold-head">
            <strong>{hi ? "दृश्य" : "View"}</strong>
            <button
              type="button"
              className="ca-icon"
              aria-label={t.city.close}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <X size={17} />
            </button>
          </div>

          <div className="ca-view-segment" role="group" aria-label={hi ? "कैमरा दृश्य" : "Camera view"}>
            <button type="button" aria-pressed={mode === "aerial"} onClick={() => setMode("aerial")}>
              <Box size={16} aria-hidden />
              {t.city.aerial}
            </button>
            <button type="button" aria-pressed={mode === "street"} onClick={() => setMode("street")}>
              <View size={16} aria-hidden />
              {t.city.street}
            </button>
          </div>

          <div className="ca-view-grid">
            <button type="button" className="ca-row" onClick={toggleNight}>
              {night ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
              <span>{night ? t.city.day : t.city.night}</span>
            </button>
            <button id="ca-motion" type="button" className="ca-row" onClick={toggleMoving}>
              {moving ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              <span>{moving ? t.city.pause : t.city.play}</span>
            </button>
            <button type="button" className="ca-row" onClick={onZoomIn}>
              <Plus size={17} aria-hidden />
              <span>{t.city.zoomIn}</span>
            </button>
            <button type="button" className="ca-row" onClick={onZoomOut}>
              <Minus size={17} aria-hidden />
              <span>{t.city.zoomOut}</span>
            </button>
            <button type="button" className="ca-row" onClick={onFaceNorth}>
              <Compass size={17} aria-hidden />
              <span>{t.city.faceNorth}</span>
            </button>
            <button type="button" className="ca-row" onClick={onRotate}>
              <RotateCw size={17} aria-hidden />
              <span>{t.city.rotate}</span>
            </button>
            <button type="button" className="ca-row" onClick={onReset}>
              <LocateFixed size={17} aria-hidden />
              <span>{t.city.reset}</span>
            </button>
            <button
              type="button"
              className="ca-row"
              onClick={() => {
                setOpen(false);
                onHideControls();
              }}
            >
              <Maximize2 size={17} aria-hidden />
              <span>{hi ? "नियंत्रण छिपाएँ" : "Hide controls"}</span>
            </button>
          </div>

          <div className="ca-view-section">
            <span className="ca-view-label">{t.city.move}</span>
            <div className="ca-view-move-pad" role="group" aria-label={t.city.move}>
              <HoldButton label={t.city.turnLeft} steer={steer} next={{ turn: -1 }}>
                <RotateCcw size={17} />
              </HoldButton>
              <HoldButton label={t.city.forward} steer={steer} next={{ f: 1 }}>
                <ArrowUp size={18} />
              </HoldButton>
              <HoldButton label={t.city.turnRight} steer={steer} next={{ turn: 1 }}>
                <RotateCw size={17} />
              </HoldButton>
              <HoldButton label={t.city.left} steer={steer} next={{ r: -1 }}>
                <ChevronLeft size={19} />
              </HoldButton>
              <HoldButton label={t.city.backward} steer={steer} next={{ f: -1 }}>
                <ArrowDown size={18} />
              </HoldButton>
              <HoldButton label={t.city.right} steer={steer} next={{ r: 1 }}>
                <ChevronRight size={19} />
              </HoldButton>
            </div>
          </div>

          <div className="ca-view-section">
            <span className="ca-view-label">{t.city.weather}</span>
            <div className="ca-view-weather" role="group" aria-label={t.city.weather}>
              {(
                [
                  ["live", <CloudSun key="l" size={16} aria-hidden />, t.city.liveWeather(liveWeather ? t.city.kind[liveWeather.kind] : null)],
                  ["rain", <CloudRain key="r" size={16} aria-hidden />, t.city.kind.rain],
                  ["hail", <CloudHail key="h" size={16} aria-hidden />, t.city.kind.hail],
                  ["snow", <Snowflake key="s" size={16} aria-hidden />, t.city.kind.snow],
                ] as const
              ).map(([value, icon, label]) => (
                <button key={value} type="button" className="ca-row" aria-pressed={weatherMode === value} onClick={() => setWeatherMode(value)}>
                  {icon}
                  <span className="flex-1">{label}</span>
                </button>
              ))}
            </div>
            <label className="ca-row ca-toggle">
              <Wind size={16} aria-hidden />
              <span className="flex-1">
                {liveWeather
                  ? liveWeather.windSpeed < 0.3
                    ? t.city.calm
                    : t.city.windFrom(compassPoint(liveWeather.windFrom), windKmh!)
                  : t.city.windStreaks}
              </span>
              <input type="checkbox" checked={showWind} onChange={(e) => setShowWind(e.target.checked)} />
            </label>
          </div>

          <div className="ca-view-notes">
            <p className="ca-note">
              {hi ? "धुंध उदाहरण के लिए है। PM2.5 बढ़ने पर यह घनी होती जाती है।" : "Haze is illustrative. It thickens as PM2.5 rises."}
            </p>
            <p className="ca-note">
              {hi
                ? "कुछ इमारतें और ऊँचाइयाँ उदाहरण के लिए हैं।"
                : "Some buildings are illustrative and some heights are estimated."}
            </p>
            <p className="ca-note">© OpenStreetMap · {packDate}</p>
          </div>
        </div>
      )}
    </div>
  );
}
