"use client";

import { useState,useEffect,useRef } from "react";
import { BedDouble, Building2, LocateFixed, MessageCircle, Navigation, Phone, RefreshCw } from "lucide-react";
import { HELPLINES, winterCopy } from "@/lib/cold/copy";
import { DISTRICTS } from "@/lib/cold/districts";
import { directions } from "@/lib/cold/winter-ui";
import { roundPoint } from "@/lib/plan/places";
import { useWinter } from "@/store/winter";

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
          {a.test && <p className="ca-note">{a.test.label}</p>}
          <h3 className="ca-warm-head">{w.area?.kind === "location" ? t.nearYou : district ? t.inDistrict(t.districtName(district)) : ""} · {t.shelters}</h3>
          {a.sheltersAgeHours !== null && t.oldReport(a.sheltersAgeHours) && <p className="ca-note">{t.oldReport(a.sheltersAgeHours)}</p>}
          {!a.shelters.length && <p className="ca-note">{t.noShelters}</p>}
          <ul className="ca-places">
            {a.shelters.map((s) => (
              <li key={s.nsid} className="ca-place">
                <p className="ca-place-name"><BedDouble size={17} aria-hidden />{s.name}</p>
                <p className="ca-note">{t.km(s.distanceKm)} · {t.section[s.section] ?? t.section.other} · {t.audience[s.for]}</p>
                <p className="ca-place-beds">{s.lastNightText[w.lang]}</p>
                <div className="ca-place-actions">
                  <a className="ca-primary" href="tel:14461"><Phone size={16} />{t.call("14461")}</a>
                  {!a.test && directions(s.location) && (
                    <a className="ca-chip" href={directions(s.location)!} target="_blank" rel="noopener noreferrer"><Navigation size={16} />{t.directions}</a>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="ca-note">{t.callFirst}</p>

          <h3 className="ca-warm-head">{t.warmPlaces}</h3>
          <ul className="ca-places">
            {a.warmPlaces.map((p) => (
              <li key={p.id} className="ca-place">
                <p className="ca-place-name"><Building2 size={17} aria-hidden />{p.name}</p>
                <p className="ca-note">{t.km(p.distanceKm)} · {t.publicPlace}</p>
                {directions(p) && <a className="ca-chip" href={directions(p)!} target="_blank" rel="noopener noreferrer"><Navigation size={16} />{t.directions}</a>}
              </li>
            ))}
          </ul>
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
