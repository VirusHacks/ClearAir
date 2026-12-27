import { useEffect, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  History,
  LocateFixed,
  MapPin,
  MapPinned,
  Search,
  Star,
  TrainFront,
  X,
} from "lucide-react";
import { nextDeparture, SOURCE_TEXT } from "@/lib/plan/copy";
import { usePlanCopy } from "@/components/plan/usePlanCopy";
import { TRIP_MODES } from "@/lib/plan/config";
import { pinName, publicPlaces, same, searchPlaces, swapTrip } from "@/lib/plan/places";
import { usePlanStore, type Place } from "@/store/plan-store";
import type { GeoPoint } from "@/types/api";
import { placeLabel, useMapPicker, type End } from "./usePlanner";
import type { Controls } from "./TripControls";
import { Sheet } from "./Sheet";

type Choice = { name: string; kind: "landmark" | "metro" | "saved" | "recent"; point: GeoPoint; id?: string; saved?: Place };

export function PlaceSearch({
  p,
  select,
  focus = false,
  inline = false,
  end,
}: {
  inline?: boolean;
  end?: End;
  p: Controls["p"];
  select: (item: Choice) => void;
  focus?: boolean;
}) {
  const { PLACES: P, placeTitle, lang } = usePlanCopy();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  // Runs after the sheet's showModal, and again when a location attempt ends without a start.
  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);
  const saved: Choice[] = p.savedIds
    .map((saved) => ({ saved, name: placeLabel(saved, p.labels, lang), kind: "saved" as const, point: p.places[saved]! }))
    .filter((item) => !term || item.name.toLowerCase().includes(term));
  const recent: Choice[] = term
    ? []
    : p.recent.flatMap((id) => {
        const item = publicPlaces.get(id);
        return item ? [{ ...item, kind: "recent" as const }] : [];
      });
  const results: Choice[] = [
    ...saved,
    ...recent,
    ...searchPlaces(query).filter((place) => !recent.some((item) => item.id === place.id)),
  ];
  const icons = { landmark: MapPin, metro: TrainFront, saved: Star, recent: History };
  function choose(item: Choice) {
    setQuery("");
    setIndex(-1);
    select(item);
  }
  function reset() {
    setQuery("");
    setIndex(-1);
    input.current?.focus();
  }
  const label = inline && end ? (end === "from" ? P.chooseFrom : P.chooseTo) : P.search;
  return (
    <div className="ca-place-search">
      <div className="ca-searchbox">
        <Search size={18} />
        <input
          type="search"
          ref={input}
          aria-label={label}
          placeholder={P.search}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(-1);
          }}
          aria-controls="ca-results"
          aria-activedescendant={index >= 0 ? `ca-result-${index}` : undefined}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && query) {
              e.preventDefault();
              reset();
              return;
            }
            if (!results.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              choose(results[Math.max(0, index)]);
              return;
            }
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const i = e.key === "ArrowDown" ? (index + 1) % results.length : index <= 0 ? results.length - 1 : index - 1;
            setIndex(i);
            document.getElementById(`ca-result-${i}`)?.scrollIntoView({ block: "nearest" });
          }}
        />
        {query && (
          <button type="button" className="ca-icon" aria-label={P.clear} onClick={reset}>
            <X size={17} />
          </button>
        )}
      </div>
      {!inline && <p className="ca-note my-2">{P.pilot}</p>}
      <div className="ca-results" id="ca-results" key={query}>
        {!results.length && (
          <div className="ca-empty" role="status">
            <Search size={25} />
            <strong>{P.none}</strong>
            <p className="ca-note">{P.try}</p>
          </div>
        )}
        {results.map((item, i) => {
          const Icon = icons[item.kind];
          const hint =
            item.kind === "saved"
              ? pinName(item.point, lang)
              : item.kind === "recent"
                ? P.recent + " · " + P[publicPlaces.get(item.id!)!.kind]
                : P[item.kind];
          return (
            <button
              className="ca-row"
              key={item.id ?? item.saved}
              id={`ca-result-${i}`}
              data-active={index === i}
              onClick={() => choose(item)}
            >
              <Icon size={18} />
              <span>{item.kind === "saved" ? item.name : placeTitle(item.name)}</span>
              <span className="ca-note">{hint}</span>
            </button>
          );
        })}
        {results.length > 0 && <p className="ca-note py-3">{SOURCE_TEXT.osm}</p>}
      </div>
    </div>
  );
}

export function TripEditor({ p, nav, unavailable, inline = false }: { unavailable: boolean; inline?: boolean } & Controls) {
  const { PHONE, PLACES: P, HOME, MODE_NAMES, leaveLabel, TRIP, lang } = usePlanCopy();
  const { samePlace } = usePlanCopy().reasons;
  const { panel, pick, saving, tab } = nav.screen;
  const [draft, setDraft] = useState(p.trip);
  const [end, setEnd] = useState<End>(panel === "to" || pick === "to" || (inline && p.trip.from) ? "to" : "from");
  const [review, setReview] = useState(false);
  const [privateSwap, setPrivateSwap] = useState(false);
  const [time, setTime] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const show = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  function focusSearch() {
    editor.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  }
  function activate(next: End) {
    p.cancelLocation();
    setTime(false);
    setEnd(next);
    setReview(false);
  }
  function choose(item: Choice) {
    const { point, id, saved } = item;
    const school = saved ? saved === "school" : same(p.places.school, point);
    if (id) setIds((previous) => [...previous, id]);
    const next =
      end === "from"
        ? { ...draft, from: point, gps: false }
        : { ...draft, to: point, purpose: school ? ("school" as const) : undefined };
    setDraft(next);
    if (end === "to") setPrivateSwap(false);
    activate(end === "from" && !draft.to ? "to" : end === "to" && !draft.from ? "from" : end);
    // Keyboard users land on the next step instead of the page body.
    if (next.from && next.to && !same(next.from, next.to)) {
      setReview(inline);
      requestAnimationFrame(() => show.current?.focus());
    }
    if (inline && !pick && (!next.from || !next.to)) {
      // A result far down the list must bring the next field back into view.
      const keyboard = document.activeElement?.matches('input[type="search"],button:focus-visible');
      requestAnimationFrame(() => {
        editor.current?.closest(".ca-scroll")?.scrollTo(0, 0);
        if (keyboard) focusSearch();
      });
    }
    if (pick) {
      if (inline) nav.back();
      else nav.open(pick, saving);
    }
  }
  useMapPicker(!!pick && !unavailable, (point) => {
    if (point) choose({ point, name: PHONE.pin, kind: "landmark" });
    else p.setOutside(true);
  });
  if (pick && !unavailable) return null;
  function swap() {
    setPrivateSwap(!!draft.gps);
    setDraft(swapTrip(draft, p.places.school));
    activate("to");
  }
  function commit() {
    if (!draft.from || !draft.to || same(draft.from, draft.to)) return;
    p.cancelLocation();
    const state = usePlanStore.getState();
    state.setTrip(draft);
    if (saving) state.savePlace(saving);
    for (const id of ids) state.rememberPublic(id);
    state.expireDeparture();
    void state.load();
    if (!inline) nav.finish();
  }
  function display(side: End) {
    if (side === "from" && draft.gps && draft.from) return PHONE.gps;
    const point = draft[side];
    if (!point) return side === "from" ? P.chooseFrom : P.chooseTo;
    if (side === "to" && draft.purpose === "school") return placeLabel("school", p.labels, lang);
    const id = p.savedIds.find((id) => id !== "school" && same(point, p.places[id]));
    return id ? placeLabel(id, p.labels, lang) : pinName(point, lang);
  }
  const duplicate = same(draft.from, draft.to);
  function edit(side: End) {
    activate(side);
    if (inline) requestAnimationFrame(focusSearch);
  }
  const form = (
    <div className="ca-editor" ref={editor}>
      <div className="ca-pair">
        {(["from", "to"] as const).map((side) => (
          <button key={side} className="ca-end" aria-pressed={!review && side === end} onClick={() => edit(side)}>
            <span>{HOME[side]}</span>
            <strong>{display(side)}</strong>
            {draft[side] && <Check size={16} />}
          </button>
        ))}
        {draft.from && draft.to && (
          <button className="ca-icon" aria-label={P.swap} onClick={swap}>
            <ArrowDownUp size={19} />
          </button>
        )}
      </div>
      <div className="ca-edit-options">
        <label className="ca-chip">
          <TrainFront size={16} />
          {MODE_NAMES[draft.mode]}
          <ChevronDown size={14} />
          <select
            aria-label={PHONE.mode}
            value={draft.mode}
            onChange={(e) => setDraft({ ...draft, mode: e.target.value as typeof draft.mode })}
          >
            {TRIP_MODES.map((mode) => (
              <option value={mode} key={mode}>
                {MODE_NAMES[mode]}
              </option>
            ))}
          </select>
        </label>
        <button className="ca-chip" onClick={() => setTime(!time)} aria-expanded={time}>
          <Clock3 size={16} />
          {leaveLabel(draft.leaveAt, p.now)}
          <ChevronDown size={14} />
        </button>
      </div>
      {time && (
        <div className="ca-edit-options">
          <input
            type="time"
            aria-label={PHONE.india}
            value={draft.leaveAt ? new Date(Date.parse(draft.leaveAt) + 19800000).toISOString().slice(11, 16) : ""}
            onChange={(e) => setDraft({ ...draft, leaveAt: e.target.value ? nextDeparture(e.target.value, new Date()) : null })}
          />
          <button
            className="ca-link"
            onClick={() => {
              setDraft({ ...draft, leaveAt: null });
              setTime(false);
            }}
          >
            {PHONE.now}
          </button>
        </div>
      )}
      {duplicate && (
        <p role="alert" className="ca-note">
          {samePlace}
        </p>
      )}
      {(!review || duplicate) && (
        <>
          <div className="ca-editor-tools">
            {end === "from" && (
              <button
                className="ca-link"
                disabled={p.locating}
                onClick={() =>
                  p.locate((from) => {
                    setDraft((prev) => ({ ...prev, from, gps: true }));
                    if (!draft.to) activate("to");
                    else if (inline) setReview(true);
                  })
                }
              >
                <LocateFixed size={16} />
                {p.locating ? PHONE.locating : PHONE.locate}
              </button>
            )}
            {!unavailable && (
              <button
                className="ca-link"
                id={inline ? "ca-on-map" : undefined}
                onClick={() => nav.go({ tab, pick: end, saving, inlinePick: inline }, !inline)}
              >
                <MapPinned size={16} />
                {PHONE.pick}
              </button>
            )}
          </div>
          {end === "from" && (
            <p role="status" className="ca-note mb-2">
              {p.notice || HOME.privacy}
            </p>
          )}
          {privateSwap && (
            <p role="status" className="ca-note mb-2">
              {P.privateSwap}
            </p>
          )}
          <PlaceSearch
            key={end + ":" + ids.length}
            p={p}
            select={choose}
            inline={inline}
            end={end}
            focus={!inline && !p.locating && (!draft.from || !draft.to)}
          />
        </>
      )}
      {(!inline || (draft.from && draft.to)) && (
        <button
          ref={show}
          id="ca-show"
          className="ca-primary"
          disabled={!draft.from || !draft.to || p.locating || duplicate}
          onClick={commit}
        >
          {inline ? TRIP.check : P.show}
          <ArrowRight size={18} />
        </button>
      )}
    </div>
  );
  if (inline) return form;
  return (
    <Sheet
      title={saving ? P.save + " " + placeLabel(saving, p.labels, lang) : p.trip.from && p.trip.to ? HOME.edit : HOME.plan}
      close={nav.back}
    >
      {form}
    </Sheet>
  );
}
