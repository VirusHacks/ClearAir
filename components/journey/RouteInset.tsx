"use client";

import { useMemo } from "react";
import { headingAt, trackAt, type Track } from "@/lib/journey/path";
import { previewStreets } from "@/lib/journey/route";

export default function RouteInset({ track, tick }: { track: Track; tick: number }) {
  const s = (track.length * tick) / 1000;
  const p = trackAt(track, s);
  const [dx, dz] = headingAt(track, s, 1.4);
  const x = Math.round(p.x / 20) * 20,
    z = Math.round(p.z / 20) * 20;
  const streets = useMemo(() => previewStreets(x, z), [x, z]);
  const route = useMemo(() => track.points.map(({ x, z }) => x + "," + z).join(" "), [track]);
  const angle = (-Math.atan2(dx, -dz) * 180) / Math.PI;
  const end = track.points[track.points.length - 1];
  return (
    <svg className="jr-inset" viewBox="-33 -43 66 66" aria-hidden="true">
      <g transform={`rotate(${angle}) translate(${-p.x} ${-p.z})`} strokeLinejoin="round" strokeLinecap="round" fill="none">
        <path d={streets} stroke="#607685" strokeWidth="1.25" />
        <polyline points={route} stroke="#0e242d" strokeWidth="4.7" />
        <polyline points={route} stroke="#66eced" strokeWidth="2.5" />
        <circle cx={end.x} cy={end.z} r="2.5" stroke="#fff" strokeWidth="1" fill="#f7aa5f" />
      </g>
      <path d="M0 -6L4.8 4L0 2.5L-4.8 4Z" fill="white" stroke="#142c36" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
