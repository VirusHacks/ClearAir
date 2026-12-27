"use client";

/**
 * Ask ClearAir on the Map tab: a mic on the right of the 3D city. One tap
 * starts listening; the answer is spoken, and a request to move the map
 * ("take me to the nearest park", "show shelters", "street view") is carried
 * out by the map's own controls. The question carries only what the screen
 * already shows: place names, kinds, distances, directions, AQI and the
 * district forecast, never the person's location (lib/ask/map.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { BedDouble, HeartHandshake, Loader2, MapPin, Mic, Route, Sparkles, Square, X } from "lucide-react";
import { askCopy } from "@/lib/ask/copy";
import type { MapAction, MapCamera, MapView } from "@/lib/ask/map";
import { mapContext } from "@/lib/ask/map-context";
import type { AskAnswer } from "@/lib/ask/types";
import type { Lang } from "@/lib/cold/copy";
import type { ExploreFilter } from "@/lib/cold/directions";
import type { GeoPoint } from "@/types/api";
import { AskExamples, AskInputRow, AskResult } from "../AskParts";
import { openAskCard, useAsk } from "../useAsk";
import type { Navigation } from "../useNavigation";
import "../ask.css";

export { mapContext };

/** Long enough to hear a short confirmation, then the map is clear again. */
const CLOSE_AFTER_ACTION_MS = 4000;

export interface MapControls {
  visit: (id: string) => void;
  goto: (point: GeoPoint, name: string, district: string) => void;
  filter: (f: ExploreFilter) => void;
  camera: (mode: MapCamera) => void;
}

export function MapAsk({ lang, nav, context, controls, fixture, inline = false }: {
  lang: Lang; nav: Navigation; context: () => MapView; controls: MapControls; fixture?: string | null; inline?: boolean;
}) {
  const t = askCopy(lang);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const fab = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const closing = useRef<number | undefined>(undefined);
  const keepOpen = () => window.clearTimeout(closing.current);

  function act(action: MapAction) {
    if (action.type === "visit") controls.visit(action.id);
    else if (action.type === "goto") controls.goto(action.point, action.name, action.district);
    else if (action.type === "filter") controls.filter(action.filter);
    else controls.camera(action.mode);
  }

  const ask = useAsk({
    messages: { failed: t.failed, micOff: t.micOff, notHeard: t.notHeard },
    body: () => ({ lang, view: context(), ...(fixture ? { fixture } : {}) }),
    onAnswer: (a: AskAnswer) => {
      setText("");
      const card = a.card;
      if (card?.kind !== "map" || !card.action) return;
      act(card.action);
      // The person asked the map to move: get out of the way once it has.
      if (card.action.type !== "filter" && !card.places.length) {
        keepOpen();
        // Out of the way, but the spoken confirmation plays to the end.
        closing.current = window.setTimeout(() => close(false, true), CLOSE_AFTER_ACTION_MS);
      }
    },
  });
  const { phase } = ask;

  useEffect(() => () => window.clearTimeout(closing.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close(focusButton: boolean, keepSpeaking = false) {
    keepOpen();
    ask.reset(keepSpeaking);
    setOpen(false);
    // On phones the round mic is hidden while the panel is open: focus it once it's back.
    if (focusButton) requestAnimationFrame(() => fab.current?.focus());
  }

  /** One tap to talk: opens the panel and starts listening; a second tap sends. */
  function onFab() {
    keepOpen();
    if (phase.kind === "recording") return void ask.finishMic();
    if (phase.kind === "sending") return;
    setOpen(true);
    if (ask.voice) void ask.startMic();
    else requestAnimationFrame(() => panel.current?.querySelector<HTMLInputElement>("input")?.focus());
  }

  const recording = phase.kind === "recording";
  const sending = phase.kind === "sending";
  const cardActions = useMemo(() => ({ trip: { icon: Route, label: t.openTrip }, winter: { icon: BedDouble, label: t.openShelters }, help: { icon: HeartHandshake, label: t.openHelp } }), [t]);

  return (
    <>
      <button
        ref={fab}
        id="ca-map-ask"
        type="button"
        className={inline ? "ca-map-bar-mic" : "ca-map-ask-fab"}
        data-state={recording ? "recording" : sending ? "sending" : "idle"}
        style={{ "--level": ask.level } as React.CSSProperties}
        onClick={onFab}
        aria-label={recording ? t.stop : t.mapButton}
        title={recording ? t.tapToSend : t.mapButton}
        aria-expanded={open}
        aria-controls={open ? "ca-map-ask-panel" : undefined}
      >
        {recording ? <Square size={inline ? 17 : 19} fill="currentColor" aria-hidden /> : sending ? <Loader2 size={inline ? 19 : 22} className="ca-spin" aria-hidden /> : <Mic size={inline ? 20 : 23} aria-hidden />}
      </button>
      {open && (
        <section
          ref={panel}
          id="ca-map-ask-panel"
          className="ca-map-ask ca-ask ca-surface"
          role="dialog"
          aria-labelledby="ca-map-ask-title"
          lang={lang}
          onPointerDown={keepOpen}
          onFocus={keepOpen}
        >
          <div className="ca-ask-head">
            <Sparkles size={17} aria-hidden />
            <h2 id="ca-map-ask-title">{t.mapTitle}</h2>
            <button type="button" className="ca-icon ml-auto" onClick={() => close(true)} aria-label={t.close} title={t.close}>
              <X size={18} />
            </button>
          </div>
          <AskInputRow
            t={t} phase={phase} level={ask.level} voice={ask.voice} busy={ask.busy} text={text} setText={setText}
            placeholder={t.mapPlaceholder} idPrefix="ca-map-ask"
            onSubmit={(q) => void ask.send({ text: q }, false)}
            onMic={() => void ask.startMic()} onStop={() => void ask.finishMic()} onCancel={ask.cancelMic}
          />
          {recording && <p className="ca-note ca-map-ask-tip">{t.tapToSend}</p>}
          <AskResult
            t={t} phase={phase} play={ask.play}
            actions={(a) => {
              const card = a.card;
              if (!card) return null;
              if (card.kind === "map") {
                return card.places.map((p) => (
                  <button key={p.id} type="button" className="ca-chip ca-map-ask-place" onClick={() => { controls.visit(p.id); close(false); }}>
                    <MapPin size={15} aria-hidden />
                    {t.goThere(p.name)}
                  </button>
                ));
              }
              const Icon = cardActions[card.kind].icon;
              return (
                <button id="ca-map-ask-open" type="button" className="ca-primary" onClick={() => { ask.stopAudio(); openAskCard(card, nav); }}>
                  <Icon size={17} aria-hidden />
                  {cardActions[card.kind].label}
                </button>
              );
            }}
          />
          {phase.kind === "idle" && <AskExamples label={t.mapHint} examples={t.mapExamples} ask={(q) => void ask.send({ text: q }, false)} />}
          {(phase.kind === "idle" || phase.kind === "error") && <p className="ca-note ca-ask-privacy">{t.mapNote} {t.privacy}</p>}
        </section>
      )}
    </>
  );
}
