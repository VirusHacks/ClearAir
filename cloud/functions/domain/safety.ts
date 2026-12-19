/**
 * Winter check-in alerts: contact tokens, the alert rate limit and the alert
 * text. Pure, no network. Alerts state facts only (who, when, why, where, the
 * cold, the helplines) and never a medical claim.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { badRequest } from "../shared/errors";

export type CheckInReason = "no-movement" | "fall" | "manual";
export interface CheckInAlert {
  wearer: string;
  reason: CheckInReason;
  at: string;
  /** The full fix, sent only inside an alert (approved exception to 3-decimal rounding). */
  location: { lat: number; lon: number; accuracyM: number | null } | null;
  feelsLikeC: number | null;
  heartRateBpm: number | null;
  stopUrl: string;
}

/** Alert records (with the location) expire after a day. */
export const ALERT_TTL_S = 86_400;
export const RATE = { minGapS: 600, perDay: 6 } as const;
export const MAX_CONTACTS = 5;

const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeEmail(raw: unknown): string {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) badRequest("email must be a valid email address");
  return email;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

/** The secret travels only in the emailed link; only its hash is stored. */
export function newContactToken(userId: string, contactId: string): { token: string; hash: string } {
  const secret = randomBytes(24).toString("base64url");
  return { token: `${b64(userId)}.${contactId}.${secret}`, hash: sha(secret) };
}

export function parseContactToken(token: unknown): { userId: string; contactId: string; secret: string } | null {
  if (typeof token !== "string" || token.length > 400) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  const userId = Buffer.from(parts[0], "base64url").toString("utf8");
  if (!userId || !/^[\w@.+:-]{1,200}$/.test(userId) || parts[2].length < 20) return null;
  return { userId, contactId: parts[1], secret: parts[2] };
}

export function tokenMatches(secret: string, hash: string): boolean {
  const a = Buffer.from(sha(secret), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** At most one alert per 10 minutes and six per 24 hours, per wearer. */
export function canAlert(history: readonly string[], now: Date): { ok: true } | { ok: false; retryAfterS: number } {
  const t = now.getTime();
  const times = history.map((h) => Date.parse(h)).filter((x) => Number.isFinite(x) && x <= t);
  const last = Math.max(-Infinity, ...times);
  if (t - last < RATE.minGapS * 1000) return { ok: false, retryAfterS: Math.ceil((RATE.minGapS * 1000 - (t - last)) / 1000) };
  const today = times.filter((x) => t - x < 86_400_000).sort((a, b) => a - b);
  if (today.length >= RATE.perDay) return { ok: false, retryAfterS: Math.ceil((today[0] + 86_400_000 - t) / 1000) };
  return { ok: true };
}

const istTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toLowerCase().replace(/\s+/g, " ") + " IST";
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SUBJECT = {
  en: { "no-movement": (w: string) => `ClearAir: ${w} didn't answer a check-in`, fall: (w: string) => `ClearAir: ${w} may have fallen and didn't answer`, manual: (w: string) => `ClearAir: ${w} asked for help` },
  hi: { "no-movement": (w: string) => `ClearAir: ${w} ने चेक-इन का जवाब नहीं दिया`, fall: (w: string) => `ClearAir: ${w} शायद गिर गए और जवाब नहीं दिया`, manual: (w: string) => `ClearAir: ${w} ने मदद माँगी` },
};

export function alertMessage(a: CheckInAlert, lang: "en" | "hi"): { subject: string; text: string; html: string } {
  const name = a.wearer.trim().slice(0, 40) || "Someone";
  const subject = SUBJECT[lang][a.reason](name);
  const map = a.location ? `https://maps.google.com/?q=${a.location.lat},${a.location.lon}` : null;
  const why =
    a.reason === "manual" ? `${name} pressed Send help on their ClearAir watch.`
    : a.reason === "fall" ? `${name}'s watch noticed a possible fall in the cold and got no answer for 60 seconds.`
    : `${name} hadn't moved for 20 minutes outdoors in the cold and didn't answer a check-in for 60 seconds.`;
  const lines = [
    why,
    `Time: ${istTime(a.at)}`,
    map ? `Last location: ${map}${a.location!.accuracyM != null ? ` (about ${Math.round(a.location!.accuracyM)} m)` : ""}` : "Location unavailable",
    a.feelsLikeC != null ? `Feels like ${Math.round(a.feelsLikeC)} °C there (forecast).` : null,
    a.heartRateBpm != null ? `Heart rate at the time: ${Math.round(a.heartRateBpm)} bpm (from the watch, for context only).` : null,
    "",
    "Try calling them. If you can't reach them:",
    "• Delhi night shelter helpline (DUSIB, 24×7, free): 14461",
    "• Emergency: 112",
    "",
    `You get this because ${name} added you as an emergency contact in ClearAir. Stop these alerts: ${a.stopUrl}`,
  ].filter((l): l is string => l !== null);
  const text = lang === "hi" ? `${subject}\n\n${lines.join("\n")}` : lines.join("\n");
  const html = `<p>${lines.map((l) => escape(l)).join("<br>")}</p>`
    .replace(map ? escape(map) : "\u0000", map ? `<a href="${map}">${map}</a>` : "")
    .replace(escape(a.stopUrl), `<a href="${escape(a.stopUrl)}">Stop these alerts</a>`);
  return { subject, text, html };
}
