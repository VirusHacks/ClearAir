import {
  ArrowRight,
  ChevronRight,
  CloudOff,
  Map as MapIcon,
  MapPinned,
  Pencil,
  Play,
  RefreshCw,
  Scale,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Watch,
  WifiOff,
  Wind,
} from "lucide-react";
import { HISTORY, HOME, PLACES, SHARE, MAP_TEXT, MODE_NAMES, PHONE, TRIP, WATCH, delhiTime, leaveLabel } from "@/lib/plan/copy";
import { AnswerCard } from "./AnswerCard";
import { Endpoints, Options, Shortcuts, type Controls } from "./TripControls";
import { RecentPlaces } from "./SavedPlaces";
import { winterCopy } from "@/lib/cold/copy";
import { useWinter } from "@/store/winter";
import { districtAt } from "@/lib/cold/districts";
import { StreetPreview } from "./StreetPreview";

/** Saved and recent places: the quickest way to start or change a trip. */
function Places({ p, nav }: Controls) {
  return (
    <>
      <Shortcuts p={p} nav={nav} />
      {!p.trip.to && <p className="ca-note mt-3">{HOME.savedHint}</p>}
      <RecentPlaces p={p} nav={nav} />
    </>
  );
}

/** No complete trip yet: both ends, mode and time, then one check. */
function TripEntry({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const missing = p.trip.from ? "to" : "from";
  return (
    <>
      <h1>{HOME.plan}</h1>
      <p className="ca-note mt-1">{TRIP.coverage}</p>
      {p.trip.gps && !p.trip.from && (
        <p role="status" className="ca-note mt-3 flex items-start gap-2">
          <ShieldCheck size={16} className="shrink-0" />
          {HOME.again}
        </p>
      )}
      <section className="ca-surface ca-trip-entry mt-4">
        <Endpoints p={p} nav={nav} />
        <Options p={p} nav={nav} />
        <button id="ca-check" className="ca-primary mt-3" onClick={() => nav.open(missing)}>
          {TRIP.check}
          <ArrowRight size={18} />
        </button>
        {!unavailable && (
          <button id="ca-on-map" className="ca-row mt-2" onClick={() => nav.go({ tab: "home", pick: missing })}>
            <MapPinned size={18} />
            {TRIP.onMap}
            <ChevronRight className="ml-auto" size={17} />
          </button>
        )}
        <p className="ca-note mt-2 flex items-start gap-2">
          <ShieldCheck size={16} className="shrink-0" />
          {HOME.privacy}
        </p>
      </section>
      <Places p={p} nav={nav} />
    </>
  );
}

/** A complete trip: the answer first, then one decision tool and the secondary actions. */
export function Home({ p, nav, unavailable }: Controls & { unavailable: boolean }) {
  const { answer, trip, status } = p;
  const complete = !!trip.from && !!trip.to;
  const offline = status === "offline";
  const loading = status === "loading" || status === "idle";
  const missing = answer && (!answer.air.worst || (answer.school && answer.school.aqi == null));
  const t = winterCopy(useWinter((s) => s.lang));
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
      {status === "idle" ? (
        // Before the saved trip is read from this device: hold the space instead of flashing the entry form.
        <div className="ca-pending" role="status" aria-label={MAP_TEXT.loading}>
          <div className="ca-skeleton" />
        </div>
      ) : !complete ? (
        <TripEntry p={p} nav={nav} unavailable={unavailable} />
      ) : (
        <>
          <section className="ca-route">
            <h1>{p.to}</h1>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="ca-note">
                {p.from} · {MODE_NAMES[trip.mode]} · {leaveLabel(trip.leaveAt, p.now)}
                <br />
                {TRIP.coverage}
                {answer && " · " + HOME.checked + " " + delhiTime(answer.generatedAt)}
                {p.fixture && " · " + PHONE.test}
              </p>
              <button id="ca-edit" className="ca-link shrink-0" onClick={() => nav.open("edit")}>
                <Pencil size={15} />
                {TRIP.edit}
              </button>
            </div>
            {p.expiredDeparture && <p className="ca-note mt-2" role="status">{PLACES.expired}</p>}
          </section>
          <section className="ca-surface ca-brief" aria-label={PHONE.trip}>
            {answer ? (
              <AnswerCard answer={answer} why={() => nav.open("why")} />
            ) : loading ? (
              <div role="status">
                <h2 className="ca-detail">
                  <Wind className="motion-safe:animate-pulse" />
                  {MAP_TEXT.loading}
                </h2>
                <div className="ca-skeleton" />
              </div>
            ) : (
              <div role="alert">
                <h2 className="ca-detail">
                  {offline ? <WifiOff /> : <CloudOff />}
                  {offline ? HOME.offline : PHONE.offline}
                </h2>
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
          {answer && (
            <>
              <button id="ca-compare" className="ca-primary mt-4 w-full" onClick={() => nav.open("compare")}>
                <Scale size={17} />
                {TRIP.compare}
              </button>
              <div className="ca-actions mt-2">
                {!unavailable && (
                  <button id="ca-preview" className="ca-chip" onClick={() => nav.go({ tab: "home", view: "journey" })}>
                    <Play size={16} />
                    {HOME.preview}
                  </button>
                )}
                <button id="ca-share" className="ca-chip" onClick={() => nav.open("share")}>
                  <Share2 size={16} />
                  {SHARE.button}
                </button>
              </div>
              {!unavailable && answer.timeline.length > 0 && (
                <button id="ca-forecast-map" className="ca-row mt-2" onClick={() => nav.go({ tab: "home", view: "compare", hour: 0 })}>
                  <MapIcon size={18} />
                  {TRIP.forecastMap}
                  <ChevronRight className="ml-auto" size={17} />
                </button>
              )}
            </>
          )}
          {answer && !unavailable && trip.to && (
            <section className="mt-5" aria-label={t.city.destination}>
              <h2>{t.city.destination}</h2>
              <StreetPreview
                district={districtAt(trip.to).id}
                at={trip.to}
                title={p.to}
                open={() => nav.go({ tab: "explore", district: districtAt(trip.to!).id, at: trip.to! })}
              />
            </section>
          )}
          {/* Saved places wait for the answer so the card can't push them down while it loads. */}
          {!loading && <Places p={p} nav={nav} />}
        </>
      )}
    </>
  );
}

export function Me({ nav, removed }: { nav: Controls["nav"]; removed: boolean }) {
  const w = useWinter();
  const t = winterCopy(w.lang);
  // Grouped by task: the watch, who it alerts, how ClearAir reads, and what this browser keeps.
  return (
    <>
      <h1>{t.entry.settings}</h1>
      <section className="ca-surface">
        <h2>{HOME.watch}</h2>
        <button id="ca-watch" className="ca-row mt-2" onClick={() => nav.open("watch")}>
          <Watch size={18} />
          {WATCH.connect}
          <ChevronRight className="ml-auto" size={17} />
        </button>
        <p className="ca-note mt-2">{HISTORY.where}</p>
      </section>
      <section className="ca-surface mt-4">
        <h2>{t.contacts.title}</h2>
        <p className="ca-note mt-1">{t.contacts.summary}</p>
        <button id="ca-contacts" className="ca-row mt-2" onClick={() => nav.open("contacts")}>
          <ShieldAlert size={18} />
          {t.contacts.manage}
          <ChevronRight className="ml-auto" size={17} />
        </button>
      </section>
      <section className="ca-surface mt-4">
        <h2>{t.entry.language}</h2>
        <div className="ca-options mt-2" role="group" aria-label={t.entry.language}>
          {(["en", "hi"] as const).map((lang) => (
            <button key={lang} className="ca-chip" aria-pressed={w.lang === lang} onClick={() => w.setLang(lang)} lang={lang}>
              {lang === "en" ? "English" : "हिंदी"}
            </button>
          ))}
        </div>
      </section>
      <section className="ca-surface mt-4">
        <h2>{HOME.local}</h2>
        <p className="my-3">{HOME.storage}</p>
        <p className="ca-note mb-2">{HOME.separate}</p>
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
    </>
  );
}
