"use client";

import { useState } from "react";
import { BedDouble, HeartHandshake, Route, Sparkles } from "lucide-react";
import { askCopy } from "@/lib/ask/copy";
import { roundPoint } from "@/lib/plan/places";
import { useWinter } from "@/store/winter";
import { AskExamples, AskInputRow, AskResult } from "./AskParts";
import type { Controls } from "./TripControls";
import { openAskCard, useAsk } from "./useAsk";
import "./ask.css";

/**
 * Ask ClearAir on Start and Shelter: a question by voice or text, answered
 * aloud with captions, then one button into the full trip, shelter list or
 * help sheet. The answer's facts come from ClearAir's own data (lib/ask).
 */
export function Ask({ p, nav }: Controls) {
  const lang = useWinter((s) => s.lang);
  const t = askCopy(lang);
  const [text, setText] = useState("");
  const ask = useAsk({
    messages: { failed: t.failed, micOff: t.micOff, notHeard: t.notHeard },
    body: () => {
      const from = p.trip.gps && p.trip.from ? roundPoint(p.trip.from) : null;
      return { lang, ...(from ? { at: `${from.lat},${from.lon}` } : {}), ...(p.fixture ? { fixture: p.fixture } : {}) };
    },
    onAnswer: () => setText(""),
  });
  const { phase } = ask;
  const actions = { trip: { icon: Route, label: t.openTrip }, winter: { icon: BedDouble, label: t.openShelters }, help: { icon: HeartHandshake, label: t.openHelp } };

  return (
    <section className="ca-ask" aria-labelledby="ca-ask-title" lang={lang}>
      <div className="ca-ask-head">
        <Sparkles size={17} aria-hidden />
        <h2 id="ca-ask-title">{t.title}</h2>
        <span className="ca-note">{t.hint}</span>
      </div>
      <AskInputRow
        t={t} phase={phase} level={ask.level} voice={ask.voice} busy={ask.busy} text={text} setText={setText}
        placeholder={t.placeholder} idPrefix="ca-ask"
        onSubmit={(q) => void ask.send({ text: q }, false)}
        onMic={() => void ask.startMic()} onStop={() => void ask.finishMic()} onCancel={ask.cancelMic}
      />
      <AskResult
        t={t} phase={phase} play={ask.play}
        actions={(a) => {
          const card = a.card;
          if (!card || card.kind === "map") return null;
          const Icon = actions[card.kind].icon;
          return (
            <button id="ca-ask-open" type="button" className="ca-primary" onClick={() => { ask.stopAudio(); openAskCard(card, nav); }}>
              <Icon size={17} aria-hidden />
              {actions[card.kind].label}
            </button>
          );
        }}
      />
      {phase.kind === "idle" && <AskExamples label={t.hint} examples={t.examples} ask={(q) => void ask.send({ text: q }, false)} />}
      {(phase.kind === "idle" || phase.kind === "error") && <p className="ca-note ca-ask-privacy">{t.privacy}</p>}
    </section>
  );
}
