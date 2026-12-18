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
  MapPinned,
  Plus,
  TrainFront,
} from "lucide-react";
import { HOME, MODE_NAMES, PHONE, WATCH, leaveLabel, nextDeparture } from "@/lib/plan/copy";
import { TRIP_MODES } from "@/lib/plan/config";
import type { Place } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";
import { WhyContent } from "./AnswerCard";
import { Sheet } from "./Sheet";
import { WatchPairing } from "./WatchPairing";
import { landmarks, pinName, placeKeys, updateTrip, type End, type PlannerState } from "./usePlanner";
import type { Navigation } from "./useNavigation";

const modes = { metro: TrainFront, car: Car, walk: Footprints, bus: BusFront, auto: Car, twowheeler: Bike };
export type Controls = { p: PlannerState; nav: Navigation };

export function Options({ p, nav, inSheet }: Controls & { inSheet?: boolean }) {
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
      <h2>{PHONE.saved}</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {placeKeys.map((place) => {
          const Icon = place === "office" ? BriefcaseBusiness : GraduationCap;
          const saved = p.places[place];
          const label = saved ? PHONE[place] : place === "office" ? PHONE.saveOffice : PHONE.saveSchool;
          return (
            <button id={`ca-${place}`} key={place} className="ca-shortcut" onClick={() => shortcut(place)}>
              <Icon size={19} />
              <span className="flex-1">
                {label}
                {saved && <span className="ca-note block">{pinName(saved)}</span>}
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
  return (
    <button
      id={nav.screen.panel ? "ca-locate-again" : "ca-locate"}
      disabled={p.locating}
      className="ca-row"
      onClick={() => {
        if (!nav.screen.panel) nav.open("from");
        p.locate(() => (p.trip.to ? nav.finish() : nav.open("to")));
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
  const { panel, saving, tab } = nav.screen;
  if (!panel) return null;
  const { trip, answer } = p;
  const titles = {
    watch: WATCH.connect,
    from: PHONE.from,
    to: PHONE.to,
    mode: PHONE.mode,
    time: PHONE.time,
    why: PHONE.details,
    remove: HOME.remove,
    edit: HOME.edit,
  };
  const title = saving ? (saving === "office" ? PHONE.saveOffice : PHONE.saveSchool) : titles[panel];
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
      {panel === "edit" && (
        <>
          <Endpoints p={p} nav={nav} />
          <Options p={p} nav={nav} inSheet />
        </>
      )}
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
      {(panel === "from" || panel === "to") && (
        <>
          {panel === "from" && (
            <>
              <LocationButton p={p} nav={nav} />
              <p role="status" className="ca-note px-2 py-2">
                {p.notice || HOME.privacy}
              </p>
            </>
          )}
          {!unavailable && (
            <button className="ca-row" onClick={() => nav.go({ tab, pick: panel, saving }, true)}>
              <MapPinned size={18} />
              {PHONE.pick}
            </button>
          )}
          {panel === "to" && trip.to && !saving && (
            <div className="my-3">
              <p className="ca-note">
                {PHONE.saveAs} · {pinName(trip.to)}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {placeKeys.map((place) => (
                  <button
                    className="ca-chip"
                    key={place}
                    onClick={() => {
                      p.save(place);
                      nav.finish();
                    }}
                  >
                    {p.places[place] ? PHONE.change : HOME.saveAs} · {PHONE[place]}
                  </button>
                ))}
              </div>
            </div>
          )}
          <PlaceList p={p} nav={nav} end={panel} />
        </>
      )}
    </Sheet>
  );
}

export function PlaceList({ p, nav, end }: Controls & { end: End }) {
  const { saving } = nav.screen;
  return (
    <>
      {placeKeys.map(
        (place) =>
          p.places[place] &&
          !saving && (
            <button key={place} className="ca-row" onClick={() => selectPoint({ p, nav }, end, p.places[place]!, place)}>
              <MapPin size={16} />
              {PHONE[place]}
            </button>
          ),
      )}
      <p className="ca-note mt-3 px-2">{HOME.coverage}</p>
      {landmarks.map(({ point, name }) => (
        <button className="ca-row" key={name} onClick={() => selectPoint({ p, nav }, end, point)}>
          <MapPin size={16} />
          {name}
        </button>
      ))}
    </>
  );
}
