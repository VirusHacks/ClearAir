"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Planner } from "@/components/plan/Planner";
import { SMOG_COLOR, smogOpacity } from "@/lib/design/tokens";
import { PHONE } from "@/lib/plan/copy";
import { useJourney } from "@/store/journey";
import { useDelhiMapStore } from "@/store/delhi-map-store";
import { airView, usePlanStore } from "@/store/plan-store";
import { DELHI_VIEW } from "../world/geo/city";
import { MapLabels } from "./MapLabels";

const GeoCanvas = dynamic(() => import("../world/geo/GeoCanvas"), { ssr: false });

export default function DelhiMap() {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const preview = useJourney((s) => !!s.track);
  const error = useDelhiMapStore((s) => s.assets.error);
  const pm25 = usePlanStore((s) => airView(s.answer, s.slider)?.pm25 ?? null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      setWebgl(!!gl);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const unavailable = webgl === false || !!error;
  return (
    <main className="ca-map fixed inset-0 overflow-hidden">
      <div className="aq-sky" aria-hidden>
        <div className="aq-sky__day" />
        <div style={{ background: SMOG_COLOR, opacity: smogOpacity(pm25) }} />
      </div>
      {unavailable ? <p role="status" className="aq-panel absolute left-1/2 top-[36%] w-72 -translate-x-1/2 p-4 text-center text-sm">{PHONE.noMap}</p> : webgl && <>
        <div className="absolute inset-0 z-10" aria-hidden>
          <GeoCanvas city={DELHI_VIEW} store={useDelhiMapStore} fallbackText={PHONE.noMap} />
        </div>
        {!preview && <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"><MapLabels /></div>}
      </>}
      <Planner unavailable={unavailable} />
    </main>
  );
}
