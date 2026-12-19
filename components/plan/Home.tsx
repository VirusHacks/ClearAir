import {
  ArrowRight,
  CalendarDays,
  ArrowUpRight,
  ChevronRight,
  CloudOff,
  MapPin,
  Pencil,
  Play,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Watch,
  WifiOff,
  Wind,
} from "lucide-react";
import { AqiValue } from "@/components/ui/Aqi";
import {
  HISTORY,
  HOME,
  PLACES,
  SHARE,
  MAP_TEXT,
  MODE_NAMES,
  PHONE,
  WATCH,
  delhiTime,
  forecastSource,
  forecastClock,
  leaveLabel,
  readingAge,
} from "@/lib/plan/copy";
import type { TripAnswer } from "@/lib/plan/types";
import { AnswerCard } from "./AnswerCard";
import { LocationButton, Options, Shortcuts, type Controls } from "./TripControls";
import {RecentPlaces} from "./SavedPlaces";
import { DelhiSkyline } from "./DelhiSkyline";
import { ColdCard } from "./winter/ColdCard";
import { winterCopy } from "@/lib/cold/copy";
import { useWinter } from "@/store/winter";

function Outlook({ answer, compare }: { answer: TripAnswer; compare: (index?: number) => void }) {
  const hours = answer.timeline.slice(0, 3);
  if (!hours.length) return null;
  const age = answer.evidence.oldestReadingMin;
  return (
    <section className="ca-outlook">
      <div className="flex items-center justify-between">
        <h2>{HOME.outlook}</h2>
        <button id="ca-compare" className="ca-link" onClick={() => compare()}>
          {PHONE.compare}
          <ArrowUpRight size={16} />
        </button>
      </div>
      <div className="ca-hours">
        {hours.map(({ time, worst, basis }, i) => (
          <button
            id={`ca-hour-${i}`}
            data-hour={i}
            key={time}
            onClick={() => compare(i)}
            className={!worst ? "ca-unavailable" : ""}
          >
            <span>{basis === "now" ? MAP_TEXT.now : forecastClock(time, answer.generatedAt)}</span>
            <span className="ca-basis">{basis === "forecast" ? PHONE.forecast : MAP_TEXT.stationSource}</span>
            {worst ? (
              <>
                <strong>
                  <AqiValue aqi={worst.aqi} />
                </strong>
                <span>{worst.category}</span>
              </>
            ) : (
              <strong>{HOME.gap}</strong>
            )}
          </button>
        ))}
      </div>
      <p className="ca-note mt-2">
        {MAP_TEXT.now} · {MAP_TEXT.stationSource} · {age == null ? HOME.gap : readingAge(age)}
        <br />
        {PHONE.airForecast} ·{" "}
        {forecastSource(answer.test ? PHONE.test : MAP_TEXT.airSource, answer.air.forecastIssuedAt, answer.generatedAt)}
      </p>
    </section>
  );
}

function Welcome({ p, nav }: Controls) {
  const { trip } = p;
  const end = trip.from ? "to" : "from";
  return (
    <>
      <DelhiSkyline />
      <section className="ca-surface ca-welcome">
        <h1>{trip.to ? p.to : HOME.question}</h1>
        <p>{trip.gps && !trip.from ? HOME.again : trip.from ? HOME.planHint : HOME.intro}</p>
        <button id="ca-plan" className="ca-primary" onClick={() => nav.open(end)}>
          {HOME.plan}
          <ArrowRight size={18} />
        </button>
        {!trip.from && <LocationButton p={p} nav={nav} />}
        <button id="ca-manual" className="ca-row" onClick={() => nav.open("from")}>
          <MapPin size={19} />
          {trip.from ? p.from : HOME.start}
          <ChevronRight className="ml-auto" size={17} />
        </button>
        {!trip.from && (
          <p className="ca-note mt-3 flex items-start gap-2">
            <ShieldCheck size={16} className="shrink-0" />
            {HOME.privacy}
          </p>
        )}
      </section>
    </>
  );
}

export function Home({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const { answer, trip, status } = p;
  const complete = !!trip.from && !!trip.to;
  const offline = status === "offline";
  const loading = status === "loading" || status === "idle";
  const missing = answer && (!answer.air.worst || (answer.school && answer.school.aqi == null));
  const t = winterCopy(useWinter((s) => s.lang));
  const compare = (hour?: number) => hour===undefined ? nav.open("compare") : nav.go({ tab: "home", view: "compare", hour });
  return (
    <>
      <header className="ca-header">
        <button id="ca-to-start" className="ca-brand" onClick={() => nav.go({ tab: "start" })} aria-label={t.entry.start}>
          <Wind size={26} strokeWidth={2.4} />
          {PHONE.brand}
        </button>
        {complete && (
          <button id="ca-refresh" disabled={loading} onClick={() => void p.load()} className="ca-link">
            <RefreshCw size={15} className={loading ? "motion-safe:animate-spin" : ""} />
            {HOME.refresh}
          </button>
        )}
      </header>
      <div className="ca-dateline">
        <MapPin size={14} />
        {complete ? PHONE.city : HOME.coverage}
        <span>·</span>
        {answer ? HOME.checked + " " + delhiTime(answer.generatedAt) : delhiTime(p.now)}
        {p.fixture && <b>{PHONE.test}</b>}
      </div>
      <ColdCard p={p} nav={nav} />
      {status === "idle" ? (
        // Before the saved trip is read from this device: hold the space instead of flashing the first-visit screen.
        <div className="ca-pending" role="status" aria-label={MAP_TEXT.loading}>
          <div className="ca-skeleton" />
        </div>
      ) : !complete ? (
        <Welcome p={p} nav={nav} />
      ) : (
        <>
          <section className="ca-route">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="ca-note">
                  {HOME.from} {p.from}
                </p>
                <strong>{p.to}</strong>
              </div>
              <button id="ca-edit" className="ca-link" onClick={() => nav.open("edit")}>
                <Pencil size={15} />
                {HOME.edit}
              </button>
            </div>
            <Options p={p} nav={nav} />
            {p.expiredDeparture && <p className="ca-note mt-2" role="status">{PLACES.expired}</p>}
          </section>
          <section className="ca-surface ca-brief" aria-label={PHONE.trip}>
            {answer ? (
              <AnswerCard answer={answer} why={() => nav.open("why")} />
            ) : loading ? (
              <div role="status">
                <h1 className="ca-detail">
                  <Wind className="motion-safe:animate-pulse" />
                  {MAP_TEXT.loading}
                </h1>
                <div className="ca-skeleton" />
              </div>
            ) : (
              <div role="alert">
                <h1 className="ca-detail">
                  {offline ? <WifiOff /> : <CloudOff />}
                  {offline ? HOME.offline : PHONE.offline}
                </h1>
                <p className="mt-2">{offline ? HOME.reconnect : HOME.failure}</p>
              </div>
            )}
            {missing && <p className="ca-note mt-2">{HOME.missing}</p>}
            {(missing || (!answer && !loading)) && (
              <button id="ca-retry" className="ca-primary mt-3" onClick={() => void p.load()}>
                <RefreshCw size={16} />
                {PHONE.retry}
              </button>
            )}
          </section>
          {answer && <Outlook answer={answer} compare={compare} />}
          {answer && (
            <div className="ca-actions mt-4">
              {!unavailable && (
                <button id="ca-preview" className="ca-primary" onClick={() => nav.go({ tab: "home", view: "journey" })}>
                  <Play size={16} fill="currentColor" />
                  {HOME.preview}
                </button>
              )}
              <button id="ca-share" className="ca-chip" onClick={() => nav.open("share")}>
                <Share2 size={16} />
                {SHARE.button}
              </button>
            </div>
          )}
        </>
      )}
      {/* Saved places wait for the answer so the card can't push them down while it loads. */}
      {!loading && <Shortcuts p={p} nav={nav} />}
      {/* Trips merges into this screen in the next release; until then it stays one tap away. */}
      <button id="ca-saved" className="ca-row mt-4" onClick={() => nav.go({ tab: "trips" })}>
        <MapPin size={18} />
        {t.entry.saved}
        <ChevronRight className="ml-auto" size={17} />
      </button>
    </>
  );
}

export function Trips({ p, nav }: Controls) {
  const complete = p.trip.from && p.trip.to;
  return (
    <>
      <h1>{HOME.trips}</h1>
      <section className="ca-surface">
        <h2>{complete ? HOME.current : HOME.empty}</h2>
        {complete ? (
          <>
            <p className="my-2 flex items-center gap-2 font-semibold">
              {p.from}
              <ArrowRight size={16} />
              {p.to}
            </p>
            <p className="ca-note">
              {MODE_NAMES[p.trip.mode]} · {leaveLabel(p.trip.leaveAt, p.now)} · {HOME.india}
            </p>
          </>
        ) : (
          <p className="ca-note mt-2">{HOME.emptyHint}</p>
        )}
        <button
          id="ca-current"
          className="ca-primary mt-4"
          onClick={() => (complete ? nav.finish() : nav.open(p.trip.from ? "to" : "from"))}
        >
          {complete ? HOME.view : HOME.plan}
          <ArrowRight size={17} />
        </button>
      </section>
      <Shortcuts p={p} nav={nav} />
      {!p.trip.to && <p className="ca-note mt-3">{HOME.savedHint}</p>}
      <RecentPlaces p={p} nav={nav}/>
      <section className="ca-surface mt-6" aria-labelledby="ca-history">
        <h2 id="ca-history" className="flex items-center gap-2"><CalendarDays size={18} />{HISTORY.title}</h2>
        <p className="mt-2">{HISTORY.empty}</p>
        <p className="ca-note mt-2">{HISTORY.where}</p>
        <button id="ca-history-watch" className="ca-row mt-2" onClick={() => nav.open("watch")}>
          <Watch size={18} />
          {WATCH.connect}
          <ChevronRight className="ml-auto" size={17} />
        </button>
      </section>
    </>
  );
}

export function Me({ nav, removed }: { nav: Controls["nav"]; removed: boolean }) {
  const lang = useWinter((s) => s.lang);
  return (
    <>
      <h1>{winterCopy(lang).entry.settings}</h1>
      <section className="ca-surface">
        <h2>{HOME.local}</h2>
        <p className="my-3">{HOME.storage}</p>
        <button id="ca-remove" className="ca-row" onClick={() => nav.open("remove")}>
          <Trash2 size={18} />
          {HOME.remove}
          <ChevronRight className="ml-auto" size={17} />
        </button>
        {removed && (
          <p role="status" className="ca-note mt-2">
            {HOME.removed}
          </p>
        )}
      </section>
      <section className="ca-surface mt-4">
        <h2>{winterCopy(lang).contacts.title}</h2>
        <button id="ca-contacts" className="ca-row mt-2" onClick={() => nav.open("contacts")}>
          <ShieldAlert size={18} />
          {winterCopy(lang).contacts.title}
          <ChevronRight className="ml-auto" size={17} />
        </button>
      </section>
      <section className="ca-surface mt-4">
        <h2>{HOME.watch}</h2>
        <button id="ca-watch" className="ca-row mt-2" onClick={() => nav.open("watch")}>
          <Watch size={18} />
          {WATCH.connect}
          <ChevronRight className="ml-auto" size={17} />
        </button>
      </section>
    </>
  );
}
