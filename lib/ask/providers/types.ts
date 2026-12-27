import type { AskLang } from "../types";

/** Speech to text. `wav` is 16-bit PCM WAV, already checked for length. */
export interface Listener {
  name: string;
  transcribe(wav: Uint8Array, hint: AskLang, signal: AbortSignal): Promise<string>;
}

/** The language model: JSON for understanding, text for phrasing. */
export interface Thinker {
  name: string;
  json(system: string, user: string, schema: Record<string, unknown>, signal: AbortSignal): Promise<unknown>;
  text(system: string, user: string, signal: AbortSignal): Promise<string>;
}

/** Text to speech, returning a WAV file. */
export interface Speaker {
  name: string;
  speak(text: string, lang: AskLang, signal: AbortSignal): Promise<Uint8Array>;
}

/** Providers in order of preference; the next one is tried when one fails. */
export interface AskEngine {
  mode: "free" | "standard" | "demo";
  listen: Listener[];
  think: Thinker[];
  speak: Speaker[];
}

/** A provider failure with a status but never the request or response body (they can echo what was said). */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number | null,
    message: string,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}
