"use client";

/** The pieces every Ask ClearAir panel shares, so Start, Shelter and Map behave and read the same. */
import type { ReactNode } from "react";
import { Loader2, Mic, Send, Square, Volume2, X } from "lucide-react";
import type { askCopy } from "@/lib/ask/copy";
import type { AskAnswer } from "@/lib/ask/types";
import { shortName, type AskPhase } from "./useAsk";

type Copy = ReturnType<typeof askCopy>;

/** Typing a question, or the microphone while recording. */
export function AskInputRow({ t, phase, level, voice, busy, text, setText, placeholder, onSubmit, onMic, onStop, onCancel, idPrefix }: {
  t: Copy; phase: AskPhase; level: number; voice: boolean; busy: boolean; text: string; setText: (v: string) => void;
  placeholder: string; onSubmit: (text: string) => void; onMic: () => void; onStop: () => void; onCancel: () => void; idPrefix: string;
}) {
  if (phase.kind === "recording") {
    return (
      <div className="ca-ask-recording" role="status">
        <span className="ca-ask-meter" style={{ "--level": level } as React.CSSProperties} aria-hidden />
        <span className="flex-1">{t.listening(phase.seconds)}</span>
        <button type="button" className="ca-icon" onClick={onCancel} aria-label={t.cancel} title={t.cancel}>
          <X size={18} />
        </button>
        <button id={`${idPrefix}-stop`} type="button" className="ca-ask-mic" data-on="true" onClick={onStop} aria-label={t.stop} title={t.stop}>
          <Square size={16} fill="currentColor" />
        </button>
      </div>
    );
  }
  return (
    <form
      className="ca-ask-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !busy) onSubmit(text.trim());
      }}
    >
      <input
        id={`${idPrefix}-input`}
        type="text"
        value={text}
        maxLength={300}
        enterKeyHint="send"
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={phase.kind === "sending"}
      />
      {text.trim() ? (
        <button id={`${idPrefix}-send`} type="submit" className="ca-ask-mic" aria-label={t.send} title={t.send} disabled={busy}>
          <Send size={17} />
        </button>
      ) : (
        voice && (
          <button id={`${idPrefix}-mic`} type="button" className="ca-ask-mic" onClick={onMic} aria-label={t.speak} title={t.speak} disabled={busy}>
            <Mic size={19} />
          </button>
        )
      )}
    </form>
  );
}

/** Waiting, failure, or the answer with its actions. */
export function AskResult({ t, phase, play, actions }: { t: Copy; phase: AskPhase; play: (a: AskAnswer) => void; actions?: (a: AskAnswer) => ReactNode }) {
  const answer = phase.kind === "answered" ? phase.answer : null;
  const engines = answer ? [...new Set([answer.engines.listen, answer.engines.understand, answer.engines.speak].filter((n): n is string => !!n).map(shortName))] : [];
  return (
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
            {actions?.(answer)}
            {answer.audio && (
              <button type="button" className="ca-chip" onClick={() => play(answer)}>
                <Volume2 size={16} aria-hidden />
                {answer.heard ? t.replay : t.play}
              </button>
            )}
          </div>
          <p className="ca-note ca-ask-engines">
            {answer.replyBy === "model" && t.aiWorded + (engines.length ? " · " : "")}
            {engines.length ? t.engines(engines) : null}
          </p>
        </div>
      )}
    </div>
  );
}

/** Example questions, offered before the first question. */
export function AskExamples({ label, examples, ask }: { label: string; examples: readonly string[]; ask: (q: string) => void }) {
  return (
    <ul className="ca-ask-examples" aria-label={label}>
      {examples.map((q) => (
        <li key={q}>
          <button type="button" className="ca-chip" onClick={() => ask(q)}>
            {q}
          </button>
        </li>
      ))}
    </ul>
  );
}
