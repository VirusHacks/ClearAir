"use client";

/**
 * The shared mechanics of every Ask ClearAir panel (Start, Shelter, Map):
 * recording, sending, playing the spoken answer, and dropping late answers.
 * Each panel supplies its own request fields (language, location or map view)
 * and decides what to do with an answer. Nothing is stored on the device.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { canRecord, startRecording, type Recording } from "@/lib/ask/recorder";
import type { AskAnswer, AskCard } from "@/lib/ask/types";
import { useWinter } from "@/store/winter";
import type { Navigation } from "./useNavigation";
import { updateTrip } from "./usePlanner";

export type AskPhase =
  | { kind: "idle" }
  | { kind: "recording"; seconds: number }
  | { kind: "sending" }
  | { kind: "answered"; answer: AskAnswer }
  | { kind: "error"; message: string };

interface Options {
  /** Request fields beyond the question: lang, at or view, fixture. Read at send time. */
  body: () => Record<string, unknown>;
  /** Called with each answer; `spoken` is true for a voice question. */
  onAnswer?: (answer: AskAnswer, spoken: boolean) => void;
  messages: { failed: string; micOff: string; notHeard: string };
}

/** Longer than the server's own steps (listen, understand, speak), so a hung request ends with a message. */
const REQUEST_TIMEOUT_MS = 35_000;

const noSubscribe = () => () => {};

/** "Gemini (gemini-3.5-flash-lite)" → "Gemini": the provider, not the model id. */
export const shortName = (name: string) => name.replace(/\s*\(.*\)$/, "");

export function useAsk(options: Options) {
  const [phase, setPhase] = useState<AskPhase>({ kind: "idle" });
  const [level, setLevel] = useState(0);
  const recording = useRef<Recording | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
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

  function stopAudio() {
    audio.current?.pause();
  }

  function play(a: AskAnswer) {
    if (!a.audio) return;
    audio.current?.pause();
    audio.current = new Audio(`data:${a.audio.mimeType};base64,${a.audio.data}`);
    void audio.current.play().catch(() => {}); // Autoplay can be refused; the Play button remains.
  }

  async function send(question: { text: string } | { audio: string }, spoken: boolean): Promise<AskAnswer | null> {
    const id = ++request.current;
    stopAudio();
    setPhase({ kind: "sending" });
    const { body, messages, onAnswer } = latest.current;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        // Speech only for a spoken question: a typed answer is read, and arrives seconds sooner without it.
        body: JSON.stringify({ ...question, speak: spoken, ...body() }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const data = (await res.json().catch(() => null)) as (AskAnswer & { error?: string }) | null;
      if (id !== request.current) return null;
      if (!res.ok || !data || data.error) {
        // The panel's own words, in the person's language (the server's are English, for developers).
        setPhase({ kind: "error", message: messages.failed });
        return null;
      }
      setPhase({ kind: "answered", answer: data });
      if (spoken) play(data);
      onAnswer?.(data, spoken);
      return data;
    } catch {
      if (id === request.current) setPhase({ kind: "error", message: messages.failed });
      return null;
    }
  }

  async function finishMic() {
    const rec = recording.current;
    recording.current = null;
    setLevel(0);
    if (!rec) return;
    const wav = await rec.stop();
    // A tap too short to hold a question: say so rather than silently doing nothing.
    if (!wav) return setPhase({ kind: "error", message: latest.current.messages.notHeard });
    await send({ audio: wav }, true);
  }

  async function startMic() {
    if (recording.current) return;
    stopAudio();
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
      setPhase({ kind: "error", message: latest.current.messages.micOff });
    }
  }

  function cancelMic() {
    recording.current?.cancel();
    recording.current = null;
    setLevel(0);
    setPhase({ kind: "idle" });
  }

  /** Back to the start: drops a pending answer and the microphone; `keepSpeaking` lets a spoken answer finish. */
  function reset(keepSpeaking = false) {
    request.current++;
    recording.current?.cancel();
    recording.current = null;
    if (!keepSpeaking) stopAudio();
    setLevel(0);
    setPhase({ kind: "idle" });
  }

  return {
    phase,
    level,
    voice,
    busy: phase.kind === "sending" || phase.kind === "recording",
    answer: phase.kind === "answered" ? phase.answer : null,
    send,
    startMic,
    finishMic,
    cancelMic,
    play,
    stopAudio,
    reset,
  };
}

/** Opens the full answer: the trip card, the shelter list or the help sheet. Map cards are handled by the map. */
export function openAskCard(card: AskCard, nav: Navigation) {
  if (!card || card.kind === "map") return;
  if (card.kind === "trip") {
    // A shared location may only ever be a trip's start, and is kept in memory only.
    updateTrip({ from: card.from.point, to: card.to.point, mode: card.mode, leaveAt: card.leaveAt, gps: card.from.kind === "you", purpose: undefined });
    nav.go({ tab: "home" });
  } else if (card.kind === "winter") {
    void useWinter.getState().loadPlace(card.near.point, card.near.name);
    nav.go({ tab: "shelter" });
  } else {
    nav.open("help");
  }
}
