"use client";

import { ArrowRight, ArrowUpDown, TrainFront, Footprints, Bus, Car } from "lucide-react";
import { useState } from "react";
import { catalogue } from "@/lib/plan/places";
import { Reveal } from "./Reveal";

const stops = catalogue.filter(place => place.kind === "landmark");
const pointOf = (name:string) => {
  const {lat,lon} = stops.find(s=>s.name === name)!.point;
  return [lat,lon].join(",");
};
const modes = [["metro","Metro",TrainFront],["walk","Walk",Footprints],["bus","Bus",Bus],["car","Car",Car]] as const;

export function HowItWorks() {
  const [from,setFrom] = useState(pointOf("India Gate"));
  const [to,setTo] = useState(pointOf("Connaught Place"));
  const [mode,setMode] = useState("metro");
  function field(name: string, selected: string, change: (value:string)=>void) {
    return <label className="lp-stop">{name === "from" ? "From" : "To"}
      <select name={name} value={selected} onChange={e=>change(e.target.value)}>
        {stops.map(({name})=><option key={name} value={pointOf(name)}>{name}</option>)}
      </select>
    </label>;
  }
  return (
    <section id="trips" data-section="trips" data-tone="dark" className="lp-section lp-dark">
      <div className="lp-container lp-travel">
        <Reveal>
          <p className="lp-place">Central Delhi</p>
          <h2 className="lp-display lp-h2">Leave now or wait an hour?</h2>
          <p className="lp-lede">Compare departure times to see when the air may be cleaner and the fog lighter.</p>
        </Reveal>
        <form action="/app" className="lp-route">
          <h3 className="lp-h3">Your trip</h3>
          <div className="lp-stops">
            {field("from",from,setFrom)}
            <button type="button" className="lp-swap" aria-label="Swap start and destination" onClick={()=>{setFrom(to);setTo(from)}}><ArrowUpDown size={20}/></button>
            {field("to",to,setTo)}
          </div>
          <div className="lp-modes" role="group" aria-label="Travel mode">
            {modes.map(([key,label,Icon])=><button key={key} type="button" aria-pressed={key===mode} onClick={()=>setMode(key)}><Icon size={17}/>{label}</button>)}
          </div>
          <input type="hidden" name="mode" value={mode}/>
          {from===to && <p role="alert">Choose a different destination.</p>}
          <button className="lp-btn lp-btn--primary" disabled={from===to}>Check my trip <ArrowRight size={18}/></button>
          <a className="lp-help" href="/app?task=trip">More places and times <ArrowRight size={15}/></a>
        </form>
      </div>
    </section>
  );
}
