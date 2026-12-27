"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapPinned } from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { delhiNight } from "@/lib/cold/delhi-time";
import { cityVisibility } from "@/lib/cold/place-weather";
import { loadStreetPack } from "@/lib/cities/street-pack";
import { gateFocus, localPoint, streetFocus, type StreetPack } from "@/lib/cities/streets";
import { pointAir } from "@/lib/plan/point";
import gatePoint from "@/data/delhi-india-gate.json";
import { districtRenderer, type SceneWeather } from "@/components/world/district/renderer";
import { readBrowserDevParams } from "@/components/world/district/dev-params";
import { weatherFromCode } from "@/components/world/district/weather";
import { useWinter } from "@/store/winter";
import type { GeoPoint } from "@/types/api";
import type { LiveSnapshot } from "@/types/live";
import { chooseIndiaGatePreview } from "./preview-choice";

type Props = {
  /** District pack to draw. */
  district: string;
  /** Where to look; India Gate (New Delhi) or the district's busiest street when absent. */
  at?: GeoPoint;
  title: string;
  open: () => void;
  /** Wait until the page is idle, and skip entirely on data saver or slow connections. */
  defer?: boolean;
};

type Connection = { saveData?: boolean; effectiveType?: string };
function slowConnection() {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return !!c && (!!c.saveData || /(^|-)2g|3g/.test(c.effectiveType ?? ""));
}

/**
 * Preview card for Start (still WebP for India Gate chosen by Delhi time and PM2.5)
 * and for shelters/places (live still WebGL scene with real night and air values).
 */
export function StreetPreview({ district, at, title, open, defer = false }: Props) {
  const t = winterCopy(useWinter((s) => s.lang));
  const fixture = useWinter((s) => s.fixture);
  const dev = useMemo(() => readBrowserDevParams(), []);
  const isIndiaGateStill = district === "new-delhi" && !at;
  const [now, setNow] = useState<Date | null>(null);
  const night = now ? delhiNight(now, dev.hour) : false;

  useEffect(() => {
    const id = window.setTimeout(() => setNow(new Date()), 0);
    return () => clearTimeout(id);
  }, []);

  const root = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [allowed, setAllowed] = useState(!defer || isIndiaGateStill);
  const [skipped, setSkipped] = useState(false);
  const [visible, setVisible] = useState(isIndiaGateStill);
  const [pack, setPack] = useState<StreetPack>();
  const [failed, setFailed] = useState(false);
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/air-quality/live" + (fixture ? "?fixture=" + encodeURIComponent(fixture) : ""), {
      signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(8000)]),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!ctrl.signal.aborted && Array.isArray(body?.stations) && Array.isArray(body?.zones)) {
          setSnapshot(body as LiveSnapshot);
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [fixture]);

  useEffect(() => {
    if (!defer || isIndiaGateStill) return;
    let idle = 0;
    let soon = 0;
    const go = () => {
      if (slowConnection()) return setSkipped(true);
      const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
      idle = w.requestIdleCallback
        ? w.requestIdleCallback(() => setAllowed(true), { timeout: 2500 })
        : window.setTimeout(() => setAllowed(true), 1200);
    };
    if (document.readyState === "complete") soon = window.setTimeout(go, 0);
    else window.addEventListener("load", go, { once: true });
    return () => {
      clearTimeout(soon);
      window.removeEventListener("load", go);
      const w = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (w.cancelIdleCallback) w.cancelIdleCallback(idle);
      else clearTimeout(idle);
    };
  }, [defer, isIndiaGateStill]);

  useEffect(() => {
    if (isIndiaGateStill) return;
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [skipped, failed, isIndiaGateStill]);

  useEffect(() => {
    if (isIndiaGateStill || !allowed || !visible || pack) return;
    let left = false;
    loadStreetPack(district).then(
      (p) => !left && setPack(p),
      () => !left && setFailed(true),
    );
    return () => {
      left = true;
    };
  }, [allowed, visible, pack, district, isIndiaGateStill]);

  const targetPoint = at ?? gatePoint;
  const livePm25 = now ? pointAir(targetPoint, snapshot, now).pm25 : null;
  const liveVis = now ? cityVisibility(snapshot, now) : null;
  const liveWeather: SceneWeather = useMemo(() => {
    const w = snapshot?.weather;
    const hour = now ? snapshot?.fog?.hourly?.filter((h) => Date.parse(h.time) <= now.getTime()).at(-1) : undefined;
    return {
      kind: weatherFromCode(hour?.weatherCode, w?.precipitation ?? 0),
      windFrom: w?.windFrom ?? 315,
      windSpeed: w?.windSpeed ?? 1,
      visibilityM: liveVis,
      pm25: livePm25,
      showWind: false,
    };
  }, [snapshot, liveVis, livePm25, now]);

  useEffect(() => {
    if (isIndiaGateStill) return;
    const el = canvas.current;
    if (!pack || !visible || !el) return;
    try {
      const focus = at ? streetFocus(pack, localPoint(at, pack)) : (gateFocus(pack) ?? streetFocus(pack));
      const r = districtRenderer(el, pack, focus, night, () => setFailed(true), [], {
        still: true,
        weather: liveWeather,
        quality: dev.quality,
      });
      return () => r.dispose();
    } catch {
      queueMicrotask(() => setFailed(true));
    }
  }, [pack, visible, at, night, liveWeather, dev.quality, isIndiaGateStill]);

  if (isIndiaGateStill) {
    const src = chooseIndiaGatePreview({ night, pm25: livePm25 });
    return (
      <button ref={root} className="ca-street-preview" onClick={open} aria-label={`${title} ${t.city.previewNote} ${t.city.open3d}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={1200} height={720} alt="" className="ca-street-preview-img" />
        <span className="ca-street-preview-caption" aria-hidden>
          <span>
            <strong>{title}</strong>
            <small>{t.city.previewNote}</small>
          </span>
          <span className="ca-street-preview-open">
            <MapPinned size={15} />
            {t.city.open3d}
          </span>
        </span>
      </button>
    );
  }

  if (skipped) return null;
  if (failed) return defer ? null : <p className="ca-note my-2" role="status">{t.city.previewFailed}</p>;
  return (
    <button ref={root} className="ca-street-preview" onClick={open} aria-label={`${title} ${t.city.previewNote} ${t.city.open3d}`}>
      <canvas ref={canvas} aria-hidden />
      {!pack && <span className="ca-street-preview-wait" aria-hidden />}
      <span className="ca-street-preview-caption" aria-hidden>
        <span>
          <strong>{title}</strong>
          <small>{t.city.previewNote}</small>
        </span>
        <span className="ca-street-preview-open">
          <MapPinned size={15} />
          {t.city.open3d}
        </span>
      </span>
    </button>
  );
}
