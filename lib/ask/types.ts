import type { GeoPoint } from "../../types/api";
import type { TripMode } from "../plan/config";

export type AskLang = "en" | "hi";
export type AskIntentKind = "trip" | "shelter" | "cold" | "help" | "other";
export type AskReason = "none" | "medical" | "emergency" | "out_of_scope" | "unclear";
/** Who a shelter should be for, when the person says. */
export type AskFor = "any" | "women" | "family" | "children" | "men";

/** What the model extracted from one question. Empty strings and -1 mean "not said". */
export interface AskIntent {
  intent: AskIntentKind;
  lang: AskLang;
  from: string;
  to: string;
  near: string;
  mode: TripMode | "any";
  leaveInMinutes: number;
  reason: AskReason;
  for: AskFor;
}

export type PlaceKind = "landmark" | "metro" | "district" | "you";

/** A place name resolved against ClearAir's own Delhi catalogue, or the person's shared location. */
export interface AskPlace {
  name: string;
  point: GeoPoint;
  kind: PlaceKind;
}

/** What the screen can open next: the full trip card, the shelter list, or how to help. */
export type AskCard =
  | { kind: "trip"; from: AskPlace; to: AskPlace; mode: TripMode; leaveAt: string | null }
  | { kind: "winter"; near: AskPlace; district: string }
  | { kind: "help"; near: AskPlace | null }
  | null;

export interface AskEngines {
  listen: string | null;
  understand: string | null;
  speak: string | null;
}

export interface AskAnswer {
  version: 1;
  generatedAt: string;
  /** What ClearAir heard, for a spoken question; null for a typed one. */
  heard: string | null;
  lang: AskLang;
  intent: AskIntentKind;
  reply: string;
  /** "model": the AI phrased ClearAir's facts and every number checked out. "rules": fixed wording. */
  replyBy: "model" | "rules";
  audio: { mimeType: "audio/wav"; data: string } | null;
  card: AskCard;
  engines: AskEngines;
  mode: "free" | "standard" | "demo";
  test?: { fixture: string; label: string };
}
