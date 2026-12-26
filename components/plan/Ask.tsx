"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BedDouble, HeartHandshake, Loader2, Mic, Route, Send, Sparkles, Square, Volume2, X } from "lucide-react";
import { askCopy } from "@/lib/ask/copy";
import { canRecord, startRecording, type Recording } from "@/lib/ask/recorder";
import type { AskAnswer } from "@/lib/ask/types";
import { roundPoint } from "@/lib/plan/places";
import { useWinter } from "@/store/winter";
import type { Controls } from "./TripControls";
import { updateTrip } from "./usePlanner";
import "./ask.css";

type Phase = { kind: "idle" } | { kind: "recording"; seconds: number } | { kind: "sending" } | { kind: "answered"; answer: AskAnswer } | { kind: "error"; message: string };

const noSubscribe = () => () => {};

/** "Gemini (gemini-3.5-flash-lite)" → "Gemini": the provider, not the model id. */
const shortName = (name: string) => name.replace(/\s*\(.*\)$/, "");

/**
 * Ask ClearAir: a question by voice or text, answered aloud with captions, then
 * one button into the full trip, shelter list or help sheet. The answer's facts
 * come from ClearAir's own data (lib/ask). Nothing is stored on the device.
 */
export function Ask({ p, nav }: Controls) {
  const w = useWinter();
  const t = askCopy(w.lang);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [text, setText] = useState("");
  const [level, setLevel] = useState(0);
  const recording = useRef<Recording | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  // False on the server, then whatever this browser supports.
  const voice = useSyncExternalStore(noSubscribe, canRecord, () => false);

  // Leaving the screen stops the microphone, the speech and any late answer.
  useEffect(
    () => () => {
      request.current++;
      recording.current?.cancel();
      audio.current?.pause();
    },
    [],
  );

  function play(a: AskAnswer) {
    if (!a.audio) return;
    audio.current?.pause();
    audio.current = new Audio(`data:${a.audio.mimeType};base64,${a.audio.data}`);
    void audio.current.play().catch(() => {}); // Autoplay can be refused; the Play button remains.
  }

  async function send(body: { text: string } | { audio: string }, spoken: boolean) {
    const id = ++request.current;
    audio.current?.pause();
    setPhase({ kind: "sending" });
    const from = p.trip.gps && p.trip.from ? roundPoint(p.trip.from) : null;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          ...body,
          lang: w.lang,
          speak: true,
          ...(from ? { at: `${from.lat},${from.lon}` } : {}),
          ...(p.fixture ? { fixture: p.fixture } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as (AskAnswer & { error?: string }) | null;
      if (id !== request.current) return;
      if (!res.ok || !data || data.error) return setPhase({ kind: "error", message: res.status === 503 && data?.error ? data.error : t.failed });
      setPhase({ kind: "answered", answer: data });
      setText("");
      if (spoken) play(data);
    } catch {
      if (id === request.current) setPhase({ kind: "error", message: t.failed });
    }
  }

  async function startMic() {
    audio.current?.pause();
    try {
      let shown = -1;
      const rec = await startRecording(
        () => void finishMic(),
        (v, seconds) => {
          setLevel(v);
          const whole = Math.floor(seconds);
          if (whole !== shown && recording.current) setPhase({ kind: "recording", seconds: (shown = whole) });
        },
      );
      recording.current = rec;
      setPhase({ kind: "recording", seconds: 0 });
    } catch {
      setPhase({ kind: "error", message: t.micOff });
    }
  }

  async function finishMic() {
    const rec = recording.current;
    recording.current = null;
    setLevel(0);
    if (!rec) return;
    const wav = await rec.stop();
    if (!wav) return setPhase({ kind: "idle" });
    await send({ audio: wav }, true);
  }

  function cancelMic() {
    recording.current?.cancel();
    recording.current = null;
    setLevel(0);
    setPhase({ kind: "idle" });
  }

  function open(a: AskAnswer) {
    const card = a.card;
    if (!card) return;
    audio.current?.pause();
    if (card.kind === "trip") {
      // A shared location may only ever be a trip's start, and is kept in memory only.
      updateTrip({ from: card.from.point, to: card.to.point, mode: card.mode, leaveAt: card.leaveAt, gps: card.from.kind === "you", purpose: undefined });
      nav.go({ tab: "home" });
    } else if (card.kind === "winter") {
      void w.loadPlace(card.near.point, card.near.name);
      nav.go({ tab: "shelter" });
    } else {
      nav.open("help");
    }
  }

  const busy = phase.kind === "sending" || phase.kind === "recording";
  const answer = phase.kind === "answered" ? phase.answer : null;
  const action = answer?.card
    ? { trip: { icon: Route, label: t.openTrip }, winter: { icon: BedDouble, label: t.openShelters }, help: { icon: HeartHandshake, label: t.openHelp } }[answer.card.kind]
    : null;
  const engines = answer ? [...new Set([answer.engines.listen, answer.engines.understand, answer.engines.speak].filter((n): n is string => !!n).map(shortName))] : [];

  return (
    <section className="ca-ask" aria-labelledby="ca-ask-title" lang={w.lang}>
      <div className="ca-ask-head">
        <Sparkles size={17} aria-hidden />
        <h2 id="ca-ask-title">{t.title}</h2>
        <span className="ca-note">{t.hint}</span>
      </div>

      {phase.kind === "recording" ? (
        <div className="ca-ask-recording" role="status">
          <span className="ca-ask-meter" style={{ "--level": level } as React.CSSProperties} aria-hidden />
          <span className="flex-1">{t.listening(phase.seconds)}</span>
          <button type="button" className="ca-icon" onClick={cancelMic} aria-label={t.cancel} title={t.cancel}>
            <X size={18} />
          </button>
          <button id="ca-ask-stop" type="button" className="ca-ask-mic" data-on="true" onClick={() => void finishMic()} aria-label={t.stop} title={t.stop}>
            <Square size={16} fill="currentColor" />
          </button>
        </div>
      ) : (
        <form
          className="ca-ask-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim() && !busy) void send({ text: text.trim() }, false);
          }}
        >
          <input
            id="ca-ask-input"
            type="text"
            value={text}
            maxLength={300}
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            placeholder={t.placeholder}
            aria-label={t.title}
            disabled={phase.kind === "sending"}
          />
          {text.trim() ? (
            <button id="ca-ask-send" type="submit" className="ca-ask-mic" aria-label={t.send} title={t.send} disabled={busy}>
              <Send size={17} />
            </button>
          ) : (
            voice && (
              <button id="ca-ask-mic" type="button" className="ca-ask-mic" onClick={() => void startMic()} aria-label={t.speak} title={t.speak} disabled={busy}>
                <Mic size={19} />
              </button>
            )
          )}
        </form>
      )}

      <div aria-live="polite">
        {phase.kind === "sending" && (
          <p className="ca-ask-status">
            <Loader2 size={16} className="ca-spin" aria-hidden /> {t.thinking}
          </p>
        )}
        {phase.kind === "error" && (
          <p className="ca-ask-status" role="alert">
            {phase.message}
          </p>
        )}
        {answer && (
          <div className="ca-ask-answer" lang={answer.lang}>
            {answer.heard && <p className="ca-note">{t.heard(answer.heard)}</p>}
            {answer.test && <p className="ca-note">{answer.test.label}</p>}
            <p className="ca-ask-reply">{answer.reply}</p>
            <div className="ca-ask-actions">
              {action && answer.card && (
                <button id="ca-ask-open" type="button" className="ca-primary" onClick={() => open(answer)}>
                  <action.icon size={17} aria-hidden />
                  {action.label}
                </button>
              )}
              {answer.audio && (
                <button type="button" className="ca-chip" onClick={() => play(answer)}>
                  <Volume2 size={16} aria-hidden />
                  {answer.heard ? t.replay : t.play}
                </button>
              )}
            </div>
            <p className="ca-note ca-ask-engines">
              {engines.length ? t.engines(engines) : null}
              {answer.replyBy === "rules" && (engines.length ? " · " : "") + t.fixedWording}
            </p>
          </div>
        )}
      </div>

      {phase.kind === "idle" && (
        <ul className="ca-ask-examples" aria-label={t.hint}>
          {t.examples.map((q) => (
            <li key={q}>
              <button type="button" className="ca-chip" onClick={() => void send({ text: q }, false)}>
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(phase.kind === "idle" || phase.kind === "error") && <p className="ca-note ca-ask-privacy">{t.privacy}</p>}
    </section>
  );
}
