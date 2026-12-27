import {useState} from "react";
import {Check,ChevronRight,History,MapPin,Pencil,Plus,Trash2,Undo2,X} from "lucide-react";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import {pinName,publicPlaces} from "@/lib/plan/places";
import {usePlanStore,type Place} from "@/store/plan-store";
import {placeKeys,placeLabel,type End} from "./usePlanner";
import { placeIcon, type Controls } from "./TripControls";

export function SavedPlaces({p,nav}:Controls){
  const { PLACES: P, HOME, PHONE, lang } = usePlanCopy();
  const [editing,setEditing]=useState<Place|"new"|null>(null);
  const [value,setValue]=useState("");
  const [side,setSide]=useState<End>(p.trip.to?"to":"from");
  const [kind,setKind]=useState<Place|"custom">("custom");
  const ends=(["from","to"] as const).filter(key=>p.trip[key] && !(key==="from" && p.trip.gps));
  const rename=editing && editing!=="new";
  const duplicate=p.savedIds.some(id=>id!==editing && placeLabel(id,p.labels, lang).toLowerCase()===value.trim().toLowerCase());
  const needsName=rename||kind==="custom";
  const syncSchool=()=>{
    if(p.trip.purpose!==usePlanStore.getState().trip.purpose) void p.load();
  };
  if(editing) return <form className="ca-save-form" onSubmit={e=>{
    e.preventDefault();
    if(needsName && (!value.trim()||duplicate)) return;
    if(editing!=="new") p.renamePlace(editing,value);
    else {
      const id=kind==="custom"?`custom-${crypto.randomUUID()}` as const:kind;
      p.savePlace(id,side,kind==="custom"?value:undefined);syncSchool();
    }
    setEditing(null);
  }}>
    {!rename && <>
      <h3>{P.choose}</h3>
      {ends.map(key=><button type="button" className="ca-row" key={key} aria-pressed={key===side} onClick={()=>setSide(key)}>
        <MapPin size={17}/>{HOME[key]} · {pinName(p.trip[key]!, lang)}{key===side&&<Check size={16}/>}
      </button>)}
      <label>{HOME.saveAs}
        <select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}>
          <option value="custom">{P.custom}</option>
          {placeKeys.map(key=><option key={key} value={key}>{placeLabel(key,p.labels, lang)}{p.places[key]?" · "+PHONE.change:""}</option>)}
        </select>
      </label>
    </>}
    {needsName && <label>{P.label}
      <input autoFocus required maxLength={32} autoComplete="off" placeholder={P.customHint} value={value} onChange={e=>setValue(e.target.value)}/>
      {duplicate && <span className="ca-note" role="alert">{P.duplicate}</span>}
    </label>}
    <div className="flex gap-2 mt-4">
      <button type="button" className="ca-chip" onClick={()=>setEditing(null)}>{PHONE.cancel}</button>
      <button className="ca-primary" disabled={!!needsName && (!value.trim()||duplicate)}>{P.save}</button>
    </div>
  </form>;
  return <div className="ca-book">
    {ends.length>0?<button className="ca-primary" onClick={()=>{setValue("");setKind("custom");setEditing("new")}}><Plus size={17}/>{P.add}</button>:<p className="ca-note">{P.hint}</p>}
    {p.removed && <div role="status" className="ca-undo">{P.deleted}<button className="ca-link" onClick={()=>{p.undoRemoval();syncSchool()}}><Undo2 size={16}/>{P.undo}</button></div>}
    {p.savedIds.map(id=>{
      const label=placeLabel(id,p.labels, lang);
      const Icon=placeIcon(id);
      return <div className="ca-book-row" key={id}>
        <button className="ca-row" onClick={()=>{p.choose("to",p.places[id]!,id);if(!p.trip.from) nav.open("from");else nav.finish()}}>
          <Icon size={17}/><span>{label}<span className="ca-note block">{pinName(p.places[id]!, lang)}</span></span>
        </button>
        <button className="ca-icon" aria-label={P.rename+" "+label} onClick={()=>{setValue(label);setEditing(id)}}><Pencil size={17}/></button>
        <button className="ca-icon" aria-label={P.remove+" "+label} onClick={()=>{p.removePlace(id);syncSchool()}}><Trash2 size={17}/></button>
      </div>
    })}
    <RecentPlaces p={p} nav={nav} />
  </div>
}

export function RecentPlaces({p,nav}:Controls) {
  const { PLACES: P, placeTitle } = usePlanCopy();
  // A section of the Trips page, or a subsection under the Saved places sheet title.
  const Heading=nav.screen.panel==="manage"?"h3":"h2";
  return <div className="ca-book">
    <div className="flex items-center justify-between mt-6">
      <Heading>{P.recent}</Heading>
      {p.recent.length>0 && <button className="ca-link" aria-label={P.clearRecent} onClick={()=>p.forgetRecent()}>{P.clearRecent}</button>}
    </div>
    {nav.screen.panel!=="manage" && p.removed?.recent && <div role="status" className="ca-undo">{P.deleted}<button className="ca-link" onClick={p.undoRemoval}><Undo2 size={16}/>{P.undo}</button></div>}
    {!p.recent.length && <p className="ca-note mt-2">{P.noRecent}</p>}
    {p.recent.map(id=>{
      const item=publicPlaces.get(id);
      return item && <div className="ca-book-row" key={id}>
        <button className="ca-row" onClick={()=>{p.choose("to",item.point);p.rememberPublic(id);if(!p.trip.from) nav.open("from");else nav.finish()}}>
          <History size={17}/><span>{placeTitle(item.name)}<span className="ca-note block">{P[item.kind]}</span></span><ChevronRight size={14}/>
        </button>
        <button className="ca-icon" aria-label={P.remove+" "+placeTitle(item.name)} onClick={()=>p.forgetRecent(id)}><X size={16}/></button>
      </div>
    })}
  </div>
}
