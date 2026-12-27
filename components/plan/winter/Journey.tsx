import { placeTitle } from "@/lib/plan/place-names";
import { useEffect, useMemo, useState } from "react";
import { BedDouble, Bell, Eye, Thermometer, Hospital, Landmark, List, Navigation2, TrainFront, Trees, X, MapPinCheck } from "lucide-react";
import type { CityPin } from "@/lib/cold/city-places";
import type { cityWinterResponse } from "@/lib/cold/handler";
import type { Lang } from "@/lib/cold/copy";
import type { GeoPoint } from "@/types/api";
import type { LiveSnapshot } from "@/types/live";
import { cityVisibility, placeWeather } from "@/lib/cold/place-weather";
import { discoveryRows, type ExploreFilter, type NearbyRow, departure, distanceLabel, nearby, placeLabel, relativeDirection } from "@/lib/cold/journey";
import { districtAt } from "@/lib/cold/districts";
import { forecastAge } from "@/lib/cold/winter-ui";
import { layersAdvice } from "@/lib/cold/level";
import { pointAir } from "@/lib/plan/point";
import { aqiName } from "@/lib/plan/copy";
import { MASK_MIN_AQI } from "@/lib/plan/config";
import { getAqiCategory, getAqiColor } from "@/lib/aqi";
import { usePlanStore } from "@/store/plan-store";
import { Sheet } from "../Sheet";

export type Forecasts = Awaited<ReturnType<typeof cityWinterResponse>> | null;
type View = { point: GeoPoint; heading: number };
type Props = {
  view: View; lang: Lang; test?: string;
  forecasts?: Forecasts; snapshot: LiveSnapshot | null;
};

export function PlaceIcon({ spot }: { spot: CityPin }) {
  const Icon = spot.shelter ? BedDouble : spot.kind === "park" ? Trees : spot.kind === "hospital" ? Hospital
    : spot.kind === "metro" || spot.kind === "railway" ? TrainFront : Landmark;
  return <Icon size={17} aria-hidden />;
}

export function Conditions({ view, forecasts, snapshot, lang, test }: Props) {
  const trip = usePlanStore(s => s.trip);
  const [now, setNow] = useState(Date.now);
  const [scheduled, setScheduled] = useState(trip.leaveAt);
  const expired = usePlanStore(s => s.expiredDeparture);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (!expired || trip.leaveAt) setScheduled(trip.leaveAt);
    }, 5000);
    return () => clearInterval(timer);
  }, [expired, trip.leaveAt]);
  const hi = lang === "hi";
  const mins = trip.from && trip.to ? departure(expired ? scheduled : trip.leaveAt, now) : null;
  const fresh = forecastAge(forecasts?.coldIssuedAt, new Date(now).toISOString()) !== null;
  const district = districtAt(view.point).id;
  const feels = fresh ? forecasts?.districts.find(d => d.id === district)?.cold?.feelsLikeC ?? null : null;
  const { aqi } = pointAir(view.point, snapshot, new Date(now));
  const cues = [
    mins === null ? "" : mins === 0 ? (hi ? "निकलने का समय" : "Time to leave") : hi ? mins+" मिनट में निकलें" : "Leave in "+mins+" min",
    layersAdvice(feels) ? (hi ? "जैकेट पहनें" : "Wear a jacket") : "",
    aqi !== null && aqi >= MASK_MIN_AQI ? (hi ? "मास्क रखें" : "Pack a mask") : "",
  ].filter(Boolean).join(" · ");
  const visibility = cityVisibility(snapshot,new Date(now));
  const message = cues || (aqi === null ? (hi ? "स्थानीय AQI उपलब्ध नहीं" : "Local AQI unavailable") : (hi ? "वायु गुणवत्ता" : "Air quality") + " · " + aqiName(getAqiCategory(aqi), lang));
  return <div className="ca-conditions ca-surface">
    <small><Bell size={14} />{test && test+" · "}AQI {aqi ?? "–"}{aqi !== null && aqi >= MASK_MIN_AQI && " · "+aqiName(getAqiCategory(aqi), lang)}{feels !== null && " · "+(hi ? "महसूस " : "Feels like ")+Math.round(feels)+"°C"}</small>
    <div role="status"><strong key={message}>{message}</strong></div>
    {visibility !== null && <small className="ca-visibility"><Eye size={14}/>{hi ? "शहर में दृश्यता" : "City visibility"} {distanceLabel(visibility)}</small>}
  </div>;
}

export function PlaceReading({spot, snapshot, now, lang, detail = false}: {
  spot: CityPin; snapshot: LiveSnapshot | null; now: Date; lang: Lang; detail?: boolean;
}) {
  const {air, temp, feels, low} = placeWeather(spot,snapshot,now);
  const {aqi} = air;
  const hi = lang === "hi";
  const station = air.stations[0];
  const visibility = detail ? cityVisibility(snapshot,now) : null;
  const hasReading = aqi !== null || temp !== null;
  if (!hasReading && !detail) return null;
  return <>
    {hasReading && (
      <span className="ca-reading">
        {aqi !== null && (
          <>
            <i style={{background: getAqiColor(aqi)}} aria-hidden/>
            AQI {aqi}{detail && " · "+aqiName(getAqiCategory(aqi), lang)}
          </>
        )}
        {temp !== null && <><Thermometer size={13} aria-hidden/>{Math.round(temp)}°C</>}
      </span>
    )}
    {detail && <div className="ca-reading-source">
      {(feels !== null || low !== null) && <p>{[
        feels !== null && (hi ? "महसूस " : "Feels like ") + Math.round(feels) + "°C",
        low !== null && (hi ? "आज रात न्यूनतम " : "Low tonight ") + Math.round(low) + "°C",
      ].filter(Boolean).join(" · ")}</p>}
      <p>{station ? (hi ? "नज़दीकी स्टेशन" : "Station")+" · "+station.name+" · "+distanceLabel(station.distanceKm*1000)+" · "+Math.round(station.ageMin)+(hi ? " मिनट पहले" : " min ago") : hi ? "हाल का स्थानीय AQI उपलब्ध नहीं" : "No recent local AQI"}</p>
      {temp !== null && <p>{hi ? "ज़िले का तापमान पूर्वानुमान" : "District forecast"} · Open-Meteo</p>}
      {visibility !== null && <p>{hi ? "शहर में दृश्यता का पूर्वानुमान" : "City visibility"} · {distanceLabel(visibility)}</p>}
    </div>}
  </>;
}

const filters = [
  ["explore","Explore","घूमें"], ["parks","Parks","पार्क"], ["sights","Sights","स्थल"],
  ["transit","Transit","यातायात"], ["shelters","Shelters","आश्रय"],
] as const;

export function Journey({ view, pins, goal, visit, inspect, clear, lang, test, snapshot, now, date, note, districtShelters, filter, setFilter }: Props & {
  pins: CityPin[]; goal: CityPin | null; visit: (spot: CityPin) => void;
  inspect: (spot: CityPin) => void; clear: () => void; now: Date; date: string; note: string; districtShelters: () => void;
  /** Owned by the scene, so Ask ClearAir can change it too ("show parks"). */
  filter: ExploreFilter; setFilter: (filter: ExploreFilter) => void;
}) {
  const hi = lang === "hi";
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => nearby(view.point, pins), [view.point, pins]);
  const target = goal && rows.find(r => r.spot.id === goal.id);
  const choices = useMemo(() => discoveryRows(rows,filter), [rows,filter]);
  const [first,second,third] = target ? [target,...choices.filter(r => r.spot.id !== target.spot.id)] : choices;
  const title = hi ? "आसपास" : "Nearby";
  const direction = (r: NearbyRow) => distanceLabel(r.metres)+" "+relativeDirection(r.bearing,view.heading,lang);
  function card(row: NearbyRow, list = false) {
    const {spot,metres,bearing} = row;
    const here = metres <= 35;
    const label = here ? (hi ? "नक्शे पर यहाँ" : "In view") : direction(row);
    return <button key={spot.id} className="ca-discover ca-surface" data-kind={spot.kind ?? "shelter"} title={spot.name}
      onClick={() => { setOpen(false); if (here || spot.id === goal?.id) inspect(spot); else visit(spot); }}>
      <span><PlaceIcon spot={spot} />{list && placeLabel(spot,lang)+" · "}{label}
        {here ? <MapPinCheck size={14}/> : <Navigation2 size={13} style={{transform:"rotate("+(bearing-view.heading)+"deg)"}}/>}
      </span>
      <strong>{placeTitle(spot.name, lang)}</strong>
      <PlaceReading spot={spot} snapshot={snapshot} now={now} lang={lang}/>
    </button>;
  }
  const tabs = <div className="ca-categories ca-surface" role="group" aria-label={title}>
    {filters.map(([id,en,hindi]) => <button key={id} aria-pressed={filter === id} onClick={() => {
      if (filter !== id) { clear(); setFilter(id); }
    }}>{hi ? hindi : en}</button>)}
  </div>;
  const candidates = choices.filter(r => r.metres >= 215 && r.metres <= 1250 && r.spot.id !== goal?.id);
  const side = (r: NearbyRow) => Math.sin((r.bearing-view.heading)*Math.PI/180);
  const extra = candidates.filter(r => r !== first && r !== second && r !== third);
  const left = extra.find(r => side(r)<-0.36) ?? candidates.find(r => side(r)<-0.36);
  const right = extra.find(r => side(r)>0.36) ?? candidates.find(r => side(r)>0.36);
  const mobileHint = [left,right].filter((r): r is NearbyRow => !!r).sort((a,b) => a.metres-b.metres)[0];
  return <>
    <div className="ca-edge-hints">
      {[left,right].map((r,i) => r && <button key={r.spot.id} className={"ca-edge ca-surface "+(i ? "is-right":"is-left")+(r === mobileHint ? " is-nearest" : "")}
        onClick={() => visit(r.spot)} title={r.spot.name}>
        <span><Navigation2 size={14} style={{transform:"rotate("+(r.bearing-view.heading)+"deg)"}}/>{direction(r)}</span>
        <strong>{placeTitle(r.spot.name, lang)}</strong>
      </button>)}
    </div>
    {tabs}
    <div className="ca-discovery" aria-label={title} role="group">
      {first ? <div className="ca-primary-place">
        {card(first)}
        {goal && <button className="ca-surface ca-stop" aria-label={hi ? "यात्रा रोकें" : "Stop preview"} onClick={clear}><X size={16}/></button>}
      </div> : <p className="ca-surface ca-empty-places">{hi ? "कोई स्थान नहीं मिला" : "No mapped places in this category"}</p>}
      {second && card(second)}{third && card(third)}
      <button className="ca-surface ca-discovery-more" onClick={() => setOpen(true)}><List size={18}/>{title}</button>
      <span className="sr-only" role="status">{target && target.metres <= 35 ? (hi ? "नक्शे पर " : "Now showing ")+target.spot.name : ""}</span>
    </div>
    {open && <Sheet title={title} close={() => setOpen(false)}>
      {tabs}
      <p className="ca-note">{test} {hi ? "कैमरे से सीधी दूरी। AQI पास के स्टेशनों से और तापमान ज़िले के पूर्वानुमान से है।" : "Distances are from the map centre. Temperatures are district forecasts."}</p>
      {filter === "shelters" && <button id="ca-street-shelters" className="ca-chip" onClick={districtShelters}><BedDouble size={16}/>{hi ? "ज़िले के रैन बसेरे" : "District shelter reports"}</button>}
      <div className="ca-places-list">{choices.slice(0,18).map(r => card(r,true))}</div>
      {filter === "explore" && <>
        <h3>{hi ? "आसपास की सेवाएँ" : "Nearby services"}</h3>
        <div className="ca-places-list">{rows.filter(r=>r.spot.kind==="hospital" || r.spot.shelter).slice(0,5).map(r => card(r,true))}</div>
      </>}
      <p className="ca-note">{note} © OpenStreetMap · {date}</p>
    </Sheet>}
  </>;
}
