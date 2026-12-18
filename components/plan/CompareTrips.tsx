import { useEffect, useState } from "react";
import { useStore } from "zustand";
import {ArrowRight,Check,Clock3,RefreshCw,TrainFront} from "lucide-react";
import { createComparison } from "@/store/comparison";
import {TRIP_MODES} from "@/lib/plan/config";
import {COMPARE as C,PHONE,MODE_NAMES,TRUST,MAP_TEXT,leaveLabel,nextDeparture,forecastSource,readingAge} from "@/lib/plan/copy";
import type {TripAnswer} from "@/lib/plan/types";
import type {TripInput} from "@/store/plan-store";
import {AqiValue} from "@/components/ui/Aqi";
import type {Controls} from "./TripControls";

function Details({answer:a,trip,current}:{answer:TripAnswer;trip:TripInput;current?:boolean}){
  const worst=a.air.worst;
  const source=(name:string,issued:string|null)=>forecastSource(a.test?PHONE.test:name,issued,a.generatedAt);
  const age=a.evidence.oldestReadingMin;
  return <div className="ca-column">
    <div className="ca-choice">
      <span className="ca-note">{current?C.current:C.option}</span>
      <strong>{MODE_NAMES[trip.mode]}</strong>
      <span>{leaveLabel(trip.leaveAt,a.generatedAt)}</span>
    </div>
    <dl>
      <div><dt>{C.total}</dt><dd>{C.minutes(a.trip.minutes)}</dd></div>
      <div><dt>{C.open}</dt><dd>{C.minutes(a.trip.openMinutes)}</dd></div>
      <div><dt>{C.air} · {a.air.basis==="forecast"?PHONE.forecast:MAP_TEXT.now}</dt>
        <dd>{worst?<>{worst.category} <AqiValue aqi={worst.aqi}/></>:PHONE.unknown}</dd>
        {worst && <small>{a.air.basis==="forecast"?source(MAP_TEXT.airSource,a.air.forecastIssuedAt):MAP_TEXT.stationSource+" · "+(age==null?MAP_TEXT.unknownAge:readingAge(age))}</small>}
      </div>
      <div><dt>{C.fog}</dt><dd>{a.fog.minVisibilityM==null?C.noForecast:C.visibility(a.fog.minVisibilityM)}</dd>
        {a.fog.minVisibilityM!==null&&<small>{source(MAP_TEXT.fogSource,a.fog.issuedAt)}</small>}
      </div>
      <div><dt>{C.evidence}</dt><dd><span className={`ca-trust ca-${a.evidence.level}`}>{TRUST[a.evidence.level]}</span></dd>
        <small>{a.evidence.text}</small>
      </div>
      <div><dt>{C.routing}</dt><small>{a.trip.route==="amazon-location"?PHONE.routeService:PHONE.estimate} · {C.checked(a.generatedAt)}</small></div>
    </dl>
  </div>;
}

export function CompareTrips({p,nav}:Controls){
  const [store]=useState(createComparison);
  const c=useStore(store,s=>s);
  const [time,setTime]=useState(false);
  const [value,setValue]=useState("");
  const [same,setSame]=useState(false);
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>()=>store.getState().cancel(),[store,p.answer]);
  useEffect(()=>{
    if(!c.option?.leaveAt) return;
    const delay=Date.parse(c.option.leaveAt)-Date.now();
    if(delay<=0) return;
    const id=window.setTimeout(()=>{setNow(new Date());},delay+10);
    return ()=>window.clearTimeout(id);
  },[c.option]);
  if(!p.answer) return <p role="alert">{C.locked}</p>;
  const check=(leaveAt:string|null)=>{
    setSame(leaveAt===p.trip.leaveAt);
    void c.compare({leaveAt});
  };
  const expired=c.status==="expired"||!!(c.option?.leaveAt && Date.parse(c.option.leaveAt)<=now.getTime());
  return <div className="ca-compare">
    <div className="ca-itinerary">{p.from}<ArrowRight size={16}/>{p.to}{p.answer.test&&<span>{PHONE.test}</span>}</div>
    <div className="ca-toggle">
      {[false,true].map(t=><button key={String(t)} aria-pressed={time===t} onClick={()=>{if(t!==time){c.cancel();setSame(false);setTime(t);setNow(new Date());}}}>
        {t?<Clock3 size={16}/>:<TrainFront size={16}/>}{t?C.time:C.mode}</button>)}
    </div>
    <p className="ca-note my-2">{time?C.timeHint:C.modeHint}</p>
    {time?<form onSubmit={e=>{e.preventDefault();check(nextDeparture(value,new Date()));}}>
      <div className="ca-edit-options">
        <input required type="time" aria-label={PHONE.india} value={value} onChange={e=>{c.cancel();setSame(false);setValue(e.target.value);setNow(new Date());}}/>
        <button className="ca-chip" disabled={!value}>{C.check}</button>
        {p.trip.leaveAt && <button type="button" className="ca-link" onClick={()=>{setValue("");check(null)}}>{PHONE.now}</button>}
      </div>
      {value && <p className="ca-note mt-1">{PHONE.india} · {leaveLabel(nextDeparture(value,now),now.toISOString())}</p>}
    </form>:<div className="ca-mode-grid">{TRIP_MODES.map(mode=>
      <button key={mode} className="ca-chip" disabled={mode===p.trip.mode} aria-pressed={c.option?.mode===mode} onClick={()=>void c.compare({mode})}>
        {mode===p.trip.mode && <Check size={13}/>}{MODE_NAMES[mode]}
      </button>)}</div>}
    <div className="ca-columns">
      <Details current answer={p.answer} trip={p.trip}/>
      {c.status==="ready" && c.answer && c.option && !expired ? <Details answer={c.answer} trip={c.option}/>:
      <div className="ca-placeholder" role="status">
        <strong>{C.option}</strong>
        {expired?C.expired:c.status==="error"?C.error:c.status==="loading"?C.loading:same?C.same:C.change}
        {c.status==="error" && c.option && !expired && <button className="ca-chip" onClick={()=>void c.compare(time?{leaveAt:c.option!.leaveAt}:{mode:c.option!.mode})}><RefreshCw size={15}/>{C.retry}</button>}
      </div>}
    </div>
    <div className="ca-confirm"><button className="ca-chip" onClick={()=>{c.cancel();nav.back()}}>{PHONE.cancel}</button>
      <button className="ca-primary" id="ca-apply" disabled={c.status!=="ready"||expired} onClick={()=>{if(c.apply())nav.back()}}>{C.apply}<Check size={17}/></button>
    </div>
  </div>;
}
