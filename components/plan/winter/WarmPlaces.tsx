"use client";

import { useState,useEffect,useRef } from "react";
import { LocateFixed, MessageCircle, Phone, RefreshCw } from "lucide-react";
import { HELPLINES, winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { roundPoint } from "@/lib/plan/places";
import { useWinter } from "@/store/winter";
import { ShelterResults } from "./Shelter";

const WHATSAPP = `https://wa.me/${HELPLINES.find((h) => h.id === "dusib-whatsapp")!.whatsapp}`;

/** Nearest located shelters, then public warm places, then the helplines. Nothing is stored. */
export function WarmPlaces({ fromMap = false }: { fromMap?: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const [choosing,setChoosing]=useState(false);
  const generation=useRef(0);
  const a = w.answer;
  const cancelPending = () => { generation.current++; };
  useEffect(()=>{
    if (fromMap) return;
    // Permission status is local. Reading it never requests a fix.
    const id=generation.current;
    navigator.permissions?.query({name:"geolocation"}).then(status=>{
      if(generation.current===id && status.state==="denied" && useWinter.getState().area?.kind!=="location")setChoosing(true);
    }).catch(()=>{});
    return cancelPending;
  },[fromMap]);
  const district = a ? DISTRICTS.find((d) => d.id === a.district.id) : null;

  function locate() {
    const id=++generation.current;
    if (!navigator.geolocation) return setDenied(true);
    setDenied(false);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if(id!==generation.current)return;
        setChoosing(false);
        setLocating(false);
        void w.loadAt(roundPoint({ lat: coords.latitude, lon: coords.longitude }));
      },
      () => {
        if(id!==generation.current)return;
        setLocating(false);
        setDenied(true);
      },
      { timeout: 8000, maximumAge: 120_000 },
    );
  }

  return (
    <div className="ca-warm" lang={w.lang === "hi" ? "hi" : "en"}>
      <button className="ca-row ca-locate" onClick={locate} disabled={locating} aria-describedby="ca-warm-privacy">
        <LocateFixed size={19} />{locating ? t.loading : t.useLocation}
      </button>
      <p id="ca-warm-privacy" className="ca-note">{denied ? t.locationOff : t.locationNote}</p>
      {(denied||choosing||!a)&&<a className="ca-primary" href="tel:14461"><Phone size={17}/>{t.call("14461")}</a>}
      <details className="ca-districts" open={denied || choosing || !a}>
        <summary>{t.orDistrict}</summary>
        <div className="ca-district-grid">
          {DISTRICTS.map((d) => (
            <button key={d.id} className="ca-chip" aria-pressed={w.area?.kind === "district" && w.area.id === d.id} onClick={() => {generation.current++;setChoosing(false);setDenied(false);setLocating(false);void w.loadDistrict(d.id)}}>
              {t.districtName(d)}
            </button>
          ))}
        </div>
      </details>

      {w.status === "loading" && <p role="status" className="ca-note">{t.loading}</p>}
      {w.status === "error" && (
        <p role="alert" className="ca-note">{t.failed} <button className="ca-link" onClick={() => void w.retry()}><RefreshCw size={14} />{t.retry}</button></p>
      )}

      {a && (
        <>
          <h3 className="ca-warm-head">{w.area?.kind === "location" ? t.nearYou : w.area?.kind === "place" ? t.entry.around(w.area.name) : district ? t.inDistrict(t.districtName(district)) : ""}</h3>
          <ShelterResults />
        </>
      )}
      <Helplines />
    </div>
  );
}

export function Helplines() {
  const t = winterCopy(useWinter((s) => s.lang));
  return (
    <div className="ca-helplines">
      <a className="ca-primary" href="tel:14461"><Phone size={17} />{t.call("14461")}<span>{t.help.call}</span></a>
      <a className="ca-chip" href={WHATSAPP} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} />{t.whatsapp}</a>
      <a className="ca-chip ca-emergency" href="tel:112"><Phone size={17} />{t.call("112")}<span>{t.help.emergency}</span></a>
    </div>
  );
}
