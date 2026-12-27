"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, Building2, MapPin } from "lucide-react";
import type { District } from "@/lib/cold/districts";
import type { CityPin } from "@/lib/cold/city-places";
import { winterCopy } from "@/lib/cold/copy";
import { gateFocus, localPoint, streetFocus, type Focus, type StreetPack } from "@/lib/cities/streets";
import { useWinter } from "@/store/winter";
import { Sheet } from "../../Sheet";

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

export function StreetPicker({ pack, district, focus, pins, choose, show, close, test }: PickerProps) {
  const t = winterCopy(useWinter((s) => s.lang));
  const [query, setQuery] = useState("");
  const map = useRef<HTMLCanvasElement>(null);
  const frame = useMemo(() => {
    const ring = district.rings[0].map(([lon, lat]) => localPoint({ lat, lon }, pack));
    const xs = ring.map((p) => p[0]);
    const zs = ring.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const z0 = Math.min(...zs);
    const dx = Math.max(...xs) - x0;
    const dz = Math.max(...zs) - z0;
    const scale = Math.min(860 / dx, 510 / dz);
    return { ring, scale, left: 450 - (x0 + dx / 2) * scale, top: 275 - (z0 + dz / 2) * scale };
  }, [district, pack]);

  useEffect(() => {
    const c = map.current!.getContext("2d")!;
    const { ring, scale, left, top } = frame;
    const styles = getComputedStyle(map.current!);
    const ink = styles.getPropertyValue("--ink").trim() || "currentColor";
    const ice = styles.getPropertyValue("--ice").trim() || "currentColor";
    const canvasBg = styles.getPropertyValue("--canvas").trim() || "transparent";
    const lineStrong = styles.getPropertyValue("--line-strong").trim() || "currentColor";
    const panelSolid = styles.getPropertyValue("--panel-solid").trim() || "white";
    const ridge = styles.getPropertyValue("--ridge").trim() || "gray";

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 900, 550);
    c.setTransform(scale, 0, 0, scale, left, top);
    c.beginPath();
    ring.forEach(([x, z]) => c.lineTo(x, z));
    c.closePath();
    c.fillStyle = canvasBg;
    c.fill();
    c.strokeStyle = ridge;
    c.lineWidth = 3 / scale;
    c.stroke();
    for (const [rank, , p] of pack.roads) {
      if (rank > 3) continue;
      c.strokeStyle = rank <= 1 ? ridge : lineStrong;
      c.lineWidth = (rank <= 1 ? 2.6 : 1.1) / scale;
      c.beginPath();
      for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      c.stroke();
    }
    for (const p of pins) {
      const [x, z] = localPoint(p.location, pack);
      c.beginPath();
      c.arc(x, z, (p.shelter ? 10 : 7) / scale, 0, 2 * Math.PI);
      c.fillStyle = p.shelter ? ice : ink;
      c.fill();
      c.strokeStyle = panelSolid;
      c.lineWidth = 2 / scale;
      c.stroke();
    }
    c.beginPath();
    c.arc(focus.x, focus.z, 16 / scale, 0, 2 * Math.PI);
    c.fillStyle = panelSolid;
    c.fill();
    c.lineWidth = 7 / scale;
    c.strokeStyle = ink;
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
            const x = (((e.clientX - b.left) * 900) / b.width - frame.left) / frame.scale;
            const z = (((e.clientY - b.top) * 550) / b.height - frame.top) / frame.scale;
            let closest: CityPin | undefined;
            let dist = 30 / frame.scale;
            for (const p of pins) {
              const [a, c2] = localPoint(p.location, pack);
              const d = Math.hypot(a - x, c2 - z);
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
        {!places.length && !matches.length && !gate?.name.toLowerCase().includes(term) && (
          <p role="status">{t.city.noMatches}</p>
        )}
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
