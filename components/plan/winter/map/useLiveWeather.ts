"use client";

import { useEffect, useState } from "react";
import type { CityPin } from "@/lib/cold/city-places";
import { gateFocus, localPoint, streetFocus, type Focus, type StreetPack } from "@/lib/cities/streets";
import { loadStreetPack } from "@/lib/cities/street-pack";
import type { GeoPoint } from "@/types/api";
import type { DevMapParams } from "@/components/world/district/dev-params";

export function useStreetPack(id: string) {
  const [pack, setPack] = useState<StreetPack>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let left = false;
    const start = window.setTimeout(
      () => loadStreetPack(id).then((body) => !left && setPack(body), () => !left && setFailed(true)),
      0,
    );
    return () => {
      clearTimeout(start);
      left = true;
    };
  }, [id, attempt]);
  const retry = () => {
    setPack(undefined);
    setFailed(false);
    setAttempt((i) => i + 1);
  };
  return { pack, failed, setFailed, retry };
}

export function resolveInitialFocus(pack: StreetPack, dev: DevMapParams, first?: CityPin, at?: GeoPoint): Focus {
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
    const [x, z] = localPoint(first.location, pack);
    const gate = gateFocus(pack);
    return gate && first.name === gate.name ? gate : { ...streetFocus(pack, [x, z]), x, z, name: first.name };
  }
  if (at) return streetFocus(pack, localPoint(at, pack));
  return gateFocus(pack) ?? streetFocus(pack);
}
import { useWinter } from "@/store/winter";
import type { LiveSnapshot } from "@/types/live";
import { weatherFromCode, type WeatherKind } from "@/components/world/district/weather";

/** The live weather the scene shows: Open-Meteo, as the air-quality snapshot carries it. */
export type LiveWeather = {
  windFrom: number;
  windSpeed: number;
  humidity: number | null;
  visibilityM: number | null;
  kind: WeatherKind;
};

export function useLiveWeather() {
  const fixture = useWinter((s) => s.fixture);
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [live, setLive] = useState<LiveWeather | null>();
  useEffect(() => {
    const ctrl = new AbortController();
    const refresh = () =>
      fetch("/api/air-quality/live" + (fixture ? "?fixture=" + encodeURIComponent(fixture) : ""), {
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(10000)]),
      })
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
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setLive(null);
            setSnapshot(null);
          }
        });
    void refresh();
    const interval = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 15 * 60_000);
    return () => {
      ctrl.abort();
      clearInterval(interval);
    };
  }, [fixture]);
  return { live, snapshot };
}

/**
 * Every located shelter in the scene, this district's or a neighbour's, is built in 3D.
 * DUSIB often gives several shelters at one hospital gate the same point: set them side by side.
 */
export function placeShelters(pins: readonly CityPin[], pack: StreetPack, focus: Focus) {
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
}
