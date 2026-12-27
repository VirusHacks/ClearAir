import {
  ArrowRight,
  Bike,
  BriefcaseBusiness,
  BusFront,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Footprints,
  GraduationCap,
  LocateFixed,
  MapPin,
  House,
  Star,
  Plus,
  TrainFront,
} from "lucide-react";
import { nextDeparture } from "@/lib/plan/copy";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { TRIP_MODES } from "@/lib/plan/config";
import type { Place } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";
import { WhyContent } from "./AnswerCard";
import { Sheet } from "./Sheet";
import { WatchPairing } from "./WatchPairing";
import { placeLabel, placeKeys, updateTrip, type End, type PlannerState } from "./usePlanner";
import type { Navigation } from "./useNavigation";

import {pinName} from "@/lib/plan/places";
import {TripEditor,PlaceSearch} from "./TripEditor";
import {SavedPlaces} from "./SavedPlaces";
import {CompareTrips} from "./CompareTrips";
import { SharePreview } from "./Share";
import { WarmPlaces } from "./winter/WarmPlaces";
import { HelpSomeone } from "./winter/HelpSomeone";
import { Contacts } from "./winter/Contacts";
import { winterCopy } from "@/lib/cold/copy";
import { useWinter } from "@/store/winter";

export const placeIcon = (place: Place) =>
  place === "home" ? House : place === "school" ? GraduationCap : place === "office" ? BriefcaseBusiness : Star;

const modes = { metro: TrainFront, car: Car, walk: Footprints, bus: BusFront, auto: Car, twowheeler: Bike };
export type Controls = { p: PlannerState; nav: Navigation };

export function Options({ p, nav, inSheet }: Controls & { inSheet?: boolean }) {
  const { MODE_NAMES, leaveLabel } = usePlanCopy();
  const { trip } = p;
  const Mode = modes[trip.mode];
  return (
    <div className="ca-options">
      <button id={inSheet ? undefined : "ca-mode"} className="ca-chip" onClick={() => nav.open("mode")}>
        <Mode size={17} />
        {MODE_NAMES[trip.mode]}
        <ChevronDown size={14} />
      </button>
      <button id={inSheet ? undefined : "ca-time"} className="ca-chip" onClick={() => nav.open("time")}>
        <Clock3 size={16} />
        {leaveLabel(trip.leaveAt, p.now)}
        <ChevronDown size={14} />
      </button>
    </div>
  );
}

export function Endpoints({ p, nav }: Controls) {
  const { HOME } = usePlanCopy();
  return (
    <div className="ca-ends">
      {(["from", "to"] as const).map((end) => (
        <button key={end} id={`ca-${end}`} className="ca-row" onClick={() => nav.open(end)}>
          {end === "from" ? <LocateFixed size={18} /> : <MapPin size={18} />}
          <span className="flex-1 text-left">
            <span className="ca-note block">{HOME[end]}</span>
            {p[end]}
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </div>
  );
}

export function Shortcuts({ p, nav }: Controls) {
  const { PHONE, PLACES, lang } = usePlanCopy();
  function shortcut(place: Place) {
    const saved = p.places[place];
    if (saved) {
      p.choose("to", saved, place);
      if (p.trip.from) nav.finish();
      else nav.open("from");
    } else if (p.trip.to) p.save(place);
    else nav.open("to", place);
  }
  return (
    <section className="ca-shortcuts">
      <div className="flex items-center justify-between">
        <h2>{PHONE.saved}</h2>
        <button id="ca-manage" className="ca-link" onClick={()=>nav.open("manage")}>{PLACES.manage}<ChevronRight size={15}/></button>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {([...placeKeys,...p.savedIds.filter(id=>id.startsWith("custom-"))] as Place[]).map((place) => {
          const Icon = placeIcon(place);
          const saved = p.places[place];
          const label = saved ? placeLabel(place,p.labels, lang) : place==="home"?PLACES.saveHome:place === "office" ? PHONE.saveOffice : PHONE.saveSchool;
          return (
            <button id={`ca-${place}`} key={place} className="ca-shortcut" onClick={() => shortcut(place)}>
              <Icon size={19} />
              <span className="flex-1">
                {label}
                {saved && <span className="ca-note block">{pinName(saved, lang)}</span>}
              </span>
              {saved ? <ChevronRight size={15} /> : <Plus size={15} />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function LocationButton({ p, nav }: Controls) {
  const { PHONE } = usePlanCopy();
  return (
    <button
      id={nav.screen.panel ? "ca-locate-again" : "ca-locate"}
      disabled={p.locating}
      className="ca-row"
      onClick={() => {
        if (!nav.screen.panel) nav.open("from");
        p.locate(from=>{updateTrip({from,gps:true}); if(p.trip.to) nav.finish();else nav.open("to");});
      }}
    >
      <LocateFixed size={19} />
      {p.locating ? PHONE.locating : PHONE.locate}
      <ChevronRight className="ml-auto" size={17} />
    </button>
  );
}

export function selectPoint({ p, nav }: Controls, end: End, point: GeoPoint, place?: Place) {
  const { saving } = nav.screen;
  p.choose(end, point, place, saving);
  if (end === "from" && !p.trip.to) nav.open("to");
  else if (end === "to" && !p.trip.from) nav.open("from");
  else nav.finish();
}

export function TripSheet({ p, nav, unavailable, removed }: Controls & { unavailable: boolean; removed: () => void }) {
  const { WATCH, PHONE, HOME, COMPARE, SHARE, MODE_NAMES } = usePlanCopy();
  const { panel, pick } = nav.screen;
  const lang = useWinter((s) => s.lang);
  if(nav.screen.inlinePick) return null;
  if(pick || panel==="from" || panel==="to" || panel==="edit") return <TripEditor key={p.trip.gps && p.trip.from?"gps":"manual"} p={p} nav={nav} unavailable={unavailable}/>;
  const wt = winterCopy(lang);
  // "streets" is the district scene's own search sheet; the scene draws it.
  if (!panel || panel === "streets") return null;
  const { trip, answer } = p;
  const titles = {
    watch: WATCH.connect,
    from: PHONE.from,
    to: PHONE.to,
    mode: PHONE.mode,
    time: PHONE.time,
    why: PHONE.details,
    remove: HOME.remove,
    manage:PHONE.saved,compare:COMPARE.title,share:SHARE.title,
    warm:wt.findWarm,help:wt.help.title,contacts:wt.contacts.title,
  };
  const title = titles[panel];
  const complete = trip.from && trip.to;
  return (
    <Sheet key={panel} title={title} close={nav.back}>
      {panel === "watch" &&
        (complete ? (
          <WatchPairing trip={trip} fixture={answer?.test?.fixture ?? p.fixture ?? undefined} choose={() => nav.open("from")} />
        ) : (
          <>
            <p className="ca-note">{HOME.watchHint}</p>
            <button className="ca-primary mt-4" onClick={() => nav.open(trip.from ? "to" : "from")}>
              {HOME.plan}
              <ArrowRight size={17} />
            </button>
          </>
        ))}
      {panel === "why" &&
        (answer ? <WhyContent answer={answer} /> : <p role="status">{p.status === "offline" ? HOME.offline : PHONE.offline}</p>)}
      {panel === "remove" && (
        <>
          <p>{HOME.warning}</p>
          <div className="mt-5 flex gap-2">
            <button className="ca-chip" onClick={nav.back}>
              {PHONE.cancel}
            </button>
            <button
              className="ca-primary"
              onClick={() => {
                p.remove();
                removed();
                nav.back();
              }}
            >
              {HOME.confirm}
            </button>
          </div>
        </>
      )}
      {panel==="manage" && <SavedPlaces p={p} nav={nav}/>}
      {panel==="compare" && <CompareTrips p={p} nav={nav}/>}
      {panel==="share" && <SharePreview p={p} nav={nav}/>}
      {panel==="warm" && <WarmPlaces fromMap={nav.screen.tab === "explore"}/>}
      {panel==="help" && <HelpSomeone/>}
      {panel==="contacts" && <Contacts/>}
      {panel === "mode" && (
        <div className="grid grid-cols-2 gap-2">
          {TRIP_MODES.map((mode) => {
            const Icon = modes[mode];
            return (
              <button
                key={mode}
                aria-pressed={trip.mode === mode}
                className="ca-chip"
                onClick={() => {
                  updateTrip({ mode });
                  nav.back();
                }}
              >
                <Icon size={18} />
                {MODE_NAMES[mode]}
                {mode === trip.mode && <Check size={16} />}
              </button>
            );
          })}
        </div>
      )}
      {panel === "time" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get("time"));
            updateTrip({ leaveAt: nextDeparture(value, new Date()) });
            nav.back();
          }}
        >
          <label className="ca-note">
            {PHONE.india}
            <input
              name="time"
              required
              type="time"
              className="my-3 block min-h-12 w-full rounded-xl border border-[var(--line-strong)] px-4 text-lg"
              defaultValue={trip.leaveAt ? new Date(Date.parse(trip.leaveAt) + 19800000).toISOString().slice(11, 16) : "08:00"}
            />
          </label>
          <div className="flex gap-2">
            <button
              className="ca-chip flex-1"
              type="button"
              onClick={() => {
                updateTrip({ leaveAt: null });
                nav.back();
              }}
            >
              {PHONE.now}
            </button>
            <button className="ca-primary flex-1">{PHONE.set}</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

export function PlaceList({p,nav,end}:Controls & {end:End}){
  return <PlaceSearch p={p} select={item=>{
    if(item.id) p.rememberPublic(item.id);
    selectPoint({p,nav},end,item.point,item.saved);
  }}/>;
}
