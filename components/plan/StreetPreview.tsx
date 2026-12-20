"use client";

import { useEffect, useRef, useState } from "react";
import { MapPinned } from "lucide-react";
import { winterCopy } from "@/lib/cold/copy";
import { loadStreetPack } from "@/lib/cities/street-pack";
import { gateFocus, localPoint, streetFocus, type StreetPack } from "@/lib/cities/streets";
import { districtRenderer } from "@/components/world/district/renderer";
import { useWinter } from "@/store/winter";
import type { GeoPoint } from "@/types/api";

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
 * A small, still 3D view of a real place, tappable to open the full district scene there.
 * It renders only while on screen and disappears on any failure: the page never depends on it.
 */
export function StreetPreview({ district, at, title, open, defer = false }: Props) {
  const t = winterCopy(useWinter((s) => s.lang));
  const root = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [allowed, setAllowed] = useState(!defer);
  const [skipped, setSkipped] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pack, setPack] = useState<StreetPack>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!defer) return;
    let idle = 0;
    let soon = 0;
    const go = () => {
      if (slowConnection()) return setSkipped(true);
      const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
      idle = w.requestIdleCallback ? w.requestIdleCallback(() => setAllowed(true), { timeout: 2500 }) : window.setTimeout(() => setAllowed(true), 1200);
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
  }, [defer]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [skipped, failed]);

  useEffect(() => {
    if (!allowed || !visible || pack) return;
    let left = false;
    loadStreetPack(district).then(
      (p) => !left && setPack(p),
      () => !left && setFailed(true),
    );
    return () => {
      left = true;
    };
  }, [allowed, visible, pack, district]);

  useEffect(() => {
    const el = canvas.current;
    if (!pack || !visible || !el) return;
    try {
      const focus = at ? streetFocus(pack, localPoint(at, pack)) : (gateFocus(pack) ?? streetFocus(pack));
      const r = districtRenderer(el, pack, focus, false, () => setFailed(true), [], { still: true });
      return () => r.dispose();
    } catch {
      // No WebGL or a lost context: drop the preview; the page works without it.
      queueMicrotask(() => setFailed(true));
    }
  }, [pack, visible, at]);

  if (skipped) return null;
  // Asked for (Shelter, Trip): say why nothing shows. Offered unasked (Start): just step aside.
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
