"use client";

import { Loader2, Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/cold/copy";
import type { SpeakAnswer } from "@/lib/speak/handler";
import "./ask.css";

/** Which warning to read: the server writes the words from its own data. */
export type ListenRequest =
  | { kind: "cold"; district: string }
  | { kind: "trip"; from: string; to: string; mode: string; leave?: string };

const COPY = {
  en: { listen: "Listen", loading: "Getting audio…", stop: "Stop", failed: "Couldn't play the warning. It's written on this screen.", label: "Read this warning aloud" },
  hi: { listen: "सुनें", loading: "आवाज़ आ रही है…", stop: "रोकें", failed: "चेतावनी चल नहीं सकी। वह इसी स्क्रीन पर लिखी है।", label: "यह चेतावनी सुनें" },
} as const;

/** One warning plays at a time across the page. */
let playing: { audio: HTMLAudioElement; stop: () => void } | null = null;

/**
 * "Listen": asks /api/speak for one of ClearAir's own warnings and plays it,
 * with the spoken words as a caption. A recording is reused while the screen
 * shows the same warning.
 */
export function Listen({ request, lang, fixture }: { request: ListenRequest; lang: Lang; fixture?: string }) {
  const t = COPY[lang];
  const [state, setState] = useState<"idle" | "loading" | "playing" | "failed">("idle");
  const [caption, setCaption] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const key = JSON.stringify({ request, lang, fixture });
  const loadedFor = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  function stop() {
    audio.current?.pause();
    if (audio.current) audio.current.currentTime = 0;
    setState((s) => (s === "playing" ? "idle" : s));
  }

  // A different warning (new district, trip or language) needs a new recording.
  useEffect(() => {
    return () => {
      abort.current?.abort();
      audio.current?.pause();
      audio.current = null;
      loadedFor.current = null;
      setCaption(null);
      setState("idle");
    };
  }, [key]);

  async function play() {
    if (state === "playing") return stop();
    if (state === "loading") return;
    playing?.stop();
    if (!audio.current || loadedFor.current !== key) {
      setState("loading");
      abort.current = new AbortController();
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...request, lang, ...(fixture ? { fixture } : {}) }),
          signal: abort.current.signal,
        });
        const body = (await res.json().catch(() => null)) as (SpeakAnswer & { error?: string }) | { error: string; text?: string } | null;
        if (body && "text" in body && body.text) setCaption(body.text);
        if (!res.ok || !body || !("audio" in body)) {
          setState("failed");
          return;
        }
        audio.current = new Audio(`data:${body.audio.mimeType};base64,${body.audio.data}`);
        audio.current.onended = () => setState("idle");
        loadedFor.current = key;
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") setState("failed");
        return;
      }
    }
    const a = audio.current!;
    playing = { audio: a, stop };
    setState("playing");
    a.currentTime = 0;
    await a.play().catch(() => setState("failed"));
  }

  const busy = state === "loading";
  return (
    <div className="ca-listen" lang={lang}>
      <button type="button" className="ca-chip" onClick={play} aria-label={state === "playing" ? t.stop : t.label} aria-busy={busy} disabled={busy}>
        {busy ? <Loader2 size={16} className="ca-spin" aria-hidden /> : state === "playing" ? <Square size={14} aria-hidden /> : <Volume2 size={16} aria-hidden />}
        {busy ? t.loading : state === "playing" ? t.stop : t.listen}
      </button>
      {(state === "playing" || state === "failed") && caption && (
        <p className="ca-note ca-listen-caption" aria-live="polite">
          {caption}
        </p>
      )}
      {state === "failed" && (
        <p className="ca-note" role="alert">
          {t.failed}
        </p>
      )}
    </div>
  );
}
