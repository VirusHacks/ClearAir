import type { GeoPoint } from "../../types/api";
import type { TripMode } from "../plan/config";
import type { MapAction } from "./map";

export type AskLang = "en" | "hi";
/** The map-only kinds exist only when the question comes from the Map tab with its view. */
export type AskIntentKind = "trip" | "shelter" | "cold" | "help" | "other" | MapIntentKind;
export type MapIntentKind = "go" | "show" | "camera" | "around" | "cleanest" | "stay";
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
  /** Map questions only: a place name ("" for none), a kind of place, a camera change. */
  target: string;
  kind: "any" | "park" | "sight" | "transit" | "shelter" | "hospital";
  camera: "none" | "aerial" | "street" | "zoom_in" | "zoom_out";
}

/** "you": the person's shared location. "view": the Map tab's centre (distances there are from it, like the cards). */
export type PlaceKind = "landmark" | "metro" | "district" | "you" | "view";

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
  | { kind: "map"; action: MapAction | null; places: { id: string; name: string }[] }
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
