/**
 * Winter check-in: emergency contacts and alerts.
 *
 *   GET    /v1/contacts                 the signed-in user's contacts (no secrets)
 *   POST   /v1/contacts                 add an email contact; emails a confirm link
 *   DELETE /v1/contacts/{contactId}
 *   POST   /v1/contacts/invite          a 6-character code another ClearAir account can join with
 *   POST   /v1/contacts/join            request email confirmation for a device invitation
 *   POST   /v1/checkin/alert            the paired watch: alert every confirmed contact
 *   GET    /v1/contacts/confirm?token=  public link in the confirm email
 *   GET    /v1/contacts/stop?token=     public link in every message
 *
 * Contacts receive nothing until they confirm, and can stop at any time.
 * Logs carry counts and reasons only: never an address or a location.
 */
import { randomInt } from "node:crypto";
import { ALERT_TTL_S, MAX_CONTACTS, alertMessage, canAlert, newContactToken, normalizeEmail, parseContactToken, tokenMatches, type CheckInAlert, type CheckInReason } from "../domain/safety";
import type { ContactRecord } from "../repo/types";
import { HttpError, badRequest, forbidden, notFound } from "../shared/errors";
import { metric } from "../shared/log";
import { type AppContext, need } from "./context";
import { type ApiRequest, type AuthUser, type Route, ok } from "./http";

const INVITE_TTL_MS = 86_400_000;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** The API's own origin, for links in emails. */
function base(req: ApiRequest) {
  const host = req.headers.host ?? "localhost:8787";
  const proto = req.headers["x-forwarded-proto"] ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

const page = (title: string, text: string) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#102631"><h1 style="font-size:1.4rem">${title}</h1><p>${text}</p><p style="color:#465e6c">ClearAir</p></body></html>`;

const publicView = (c: ContactRecord) => ({
  contactId: c.contactId, kind: c.kind, label: c.label,
  // Earlier device invitations had no confirmation address. Require a new invitation.
  status: c.kind === "device" && !c.email ? "stopped" : c.status,
  createdAt: c.createdAt, ...(c.kind === "email" && c.email ? { email: c.email } : {}),
});

/** A fresh stop link for one message; the contact keeps the last 10 valid. */
function stopLink(req: ApiRequest, c: ContactRecord): { url: string; contact: ContactRecord } {
  const t = newContactToken(c.userId, c.contactId);
  return { url: `${base(req)}/v1/contacts/stop?token=${t.token}`, contact: { ...c, stopHashes: [t.hash, ...(c.stopHashes ?? [])].slice(0, 10) } };
}

/** Contacts and alerts need a sender; without one, say so plainly (and point to the helplines). */
function messenger(ctx: AppContext) {
  if (!ctx.messenger) throw new HttpError(503, "Emergency alerts aren't set up on this server yet. Call 14461 or 112 if you need help.");
  return ctx.messenger;
}

async function list(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  return ok({ contacts: (await need(ctx.safety, "safety").listContacts(req.user.userId)).map(publicView) });
}

async function add(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = normalizeEmail(body.email);
  const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 40) : email.split("@")[0];
  const owner = typeof body.ownerName === "string" && body.ownerName.trim() ? body.ownerName.trim().slice(0, 40) : "A ClearAir user";
  const contact = await requestConsent(req, ctx, req.user.userId, email, label, owner);
  return ok(publicView(contact), 201);
}

async function requestConsent(req: ApiRequest, ctx: AppContext, userId: string, email: string, label: string, owner: string, contactUserId?: string) {
  const safety = need(ctx.safety, "safety");
  const sender = messenger(ctx);
  const existing = await safety.listContacts(userId);
  if (existing.some((c) => c.email === email || (contactUserId && c.contactUserId === contactUserId))) badRequest("Already a contact");
  if (existing.length >= MAX_CONTACTS) badRequest(`At most ${MAX_CONTACTS} emergency contacts`);
  const contactId = ctx.newId().replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
  const token = newContactToken(userId, contactId);
  const draft: ContactRecord = {
    userId, contactId, email, label, status: "pending", tokenHash: token.hash, createdAt: ctx.clock().toISOString(),
    ...(contactUserId ? { kind: "device", contactUserId } : { kind: "email" }),
  };
  const { url: stop, contact } = stopLink(req, draft);
  await safety.putContact(contact);
  const confirm = `${base(req)}/v1/contacts/confirm?token=${token.token}`;
  const text = [
    `${owner} wants you as an emergency contact on ClearAir.`,
    "If their watch asks \"Are you OK?\" during a cold trip and they don't answer, ClearAir emails you the time and their last location.",
    ...(contactUserId ? ["You will also get a notification on your linked ClearAir devices."] : []),
    `Confirm: ${confirm}`,
    `Not you, or not now? Stop these messages: ${stop}`,
  ].join("\n\n");
  const escape = (value: string) => value.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
  try {
    await sender.email(email, {
      subject: "ClearAir: please confirm you're an emergency contact",
      text,
      html: text.split("\n\n").map((p) => `<p>${escape(p).replace(escape(confirm), `<a href="${escape(confirm)}">Confirm</a>`).replace(escape(stop), `<a href="${escape(stop)}">Stop these messages</a>`)}</p>`).join(""),
    });
  } catch (error) {
    await safety.removeContact(userId, contactId);
    throw error;
  }
  metric("ContactsAdded", 1);
  return contact;
}

async function remove(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  const safety = need(ctx.safety, "safety");
  if (!(await safety.getContact(req.user.userId, req.params.contactId))) notFound("No such contact");
  await safety.removeContact(req.user.userId, req.params.contactId);
  return ok({ removed: true });
}

/** Both links share one check; any failure gets the same message. */
async function fromLink(req: ApiRequest, ctx: AppContext, kind: "confirm" | "stop") {
  const invalid = () => new HttpError(400, "This link isn't valid. Ask for a new one.", "validation");
  const parsed = parseContactToken(req.query.token);
  if (!parsed) throw invalid();
  const contact = await need(ctx.safety, "safety").getContact(parsed.userId, parsed.contactId);
  const hashes = contact ? (kind === "confirm" ? [contact.tokenHash] : [contact.tokenHash, ...(contact.stopHashes ?? [])]) : [];
  if (!contact || !hashes.some((h) => tokenMatches(parsed.secret, h))) throw invalid();
  return contact;
}

async function confirm(req: ApiRequest, ctx: AppContext) {
  try {
    const c = await fromLink(req, ctx, "confirm");
    if (c.status === "stopped") badRequest("This link isn't valid. Ask for a new one.");
    if (c.status === "pending") {
      const changed = await need(ctx.safety, "safety").updateContact({ ...c, status: "confirmed", confirmedAt: ctx.clock().toISOString() }, "pending");
      if (!changed) badRequest("This link isn't valid. Ask for a new one.");
    }
    return { status: 200, body: { status: "confirmed" }, html: page("You're an emergency contact", "If they don't answer a ClearAir check-in in the cold, you'll get an email with the time and their last location. Every message has a link to stop.") };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message }, html: page("Link not valid", e.message) };
    throw e;
  }
}

async function stop(req: ApiRequest, ctx: AppContext) {
  try {
    const c = await fromLink(req, ctx, "stop");
    await need(ctx.safety, "safety").updateContact({ ...c, status: "stopped" }, "exists");
    return { status: 200, body: { status: "stopped" }, html: page("Alerts stopped", "You won't get ClearAir check-in alerts from this person any more.") };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message }, html: page("Link not valid", e.message) };
    throw e;
  }
}

async function invite(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
  const expires = new Date(ctx.clock().getTime() + INVITE_TTL_MS);
  await need(ctx.safety, "safety").putInvite(code, req.user.userId, expires);
  return ok({ code, expiresAt: expires.toISOString() });
}

async function join(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  const safety = need(ctx.safety, "safety");
  const body = (req.body ?? {}) as Record<string, unknown>;
  const code = String(body.code ?? "").trim().toUpperCase();
  const email = normalizeEmail(body.email ?? req.user.email);
  messenger(ctx);
  const owner = /^[A-Z0-9]{6}$/.test(code) ? await safety.takeInvite(code, ctx.clock()) : null;
  if (!owner || owner === req.user.userId) badRequest("That code isn't valid. Ask for a new one.");
  await requestConsent(req, ctx, owner!, email, req.user.username.slice(0, 40), "A ClearAir user", req.user.userId);
  return ok({ joined: true, status: "pending" });
}

const REASONS: readonly CheckInReason[] = ["no-movement", "fall", "manual"];
const num = (v: unknown, min: number, max: number, name: string) => {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) badRequest(`${name} is out of range`);
  return v as number;
};

async function checkInAlert(req: ApiRequest & { user: AuthUser }, ctx: AppContext) {
  const watchClient = ctx.config.devMode ? "local-watch" : ctx.config.cognito?.watchClientId;
  if (!watchClient || req.user.clientId !== watchClient) forbidden("Pair your watch to send a check-in alert.");
  const safety = need(ctx.safety, "safety");
  const body = (req.body ?? {}) as Record<string, unknown>;
  const reason = body.reason as CheckInReason;
  if (!REASONS.includes(reason)) badRequest(`reason must be one of ${REASONS.join(", ")}`);
  const wearer = typeof body.wearer === "string" && body.wearer.trim() ? body.wearer.trim().slice(0, 40) : "A ClearAir user";
  const loc = body.location as Record<string, unknown> | null | undefined;
  const location = loc
    ? { lat: num(loc.lat, -90, 90, "location.lat")!, lon: num(loc.lon, -180, 180, "location.lon")!, accuracyM: num(loc.accuracyM, 0, 100_000, "location.accuracyM") }
    : null;
  if (location && (location.lat === null || location.lon === null)) badRequest("location needs lat and lon");
  messenger(ctx);
  const now = ctx.clock();
  const allowed = canAlert(await safety.recentAlerts(req.user.userId, new Date(now.getTime() - 86_400_000)), now);
  if (!allowed.ok) return ok({ error: "An alert was just sent. Call 14461 or 112 if you need help now.", retryAfterS: allowed.retryAfterS }, 429);

  const confirmed = (await safety.listContacts(req.user.userId)).filter((c) => c.status === "confirmed" && c.email);
  const at = now.toISOString();
  let sent = 0;
  for (const c of confirmed) {
    const { url, contact } = stopLink(req, c);
    const alert: CheckInAlert = { wearer, reason, at, location, feelsLikeC: num(body.feelsLikeC, -40, 60, "feelsLikeC"), heartRateBpm: num(body.heartRateBpm, 20, 250, "heartRateBpm"), stopUrl: url };
    const message = alertMessage(alert, "en");
    try {
      // Register the stop link before delivery. A later write could undo a concurrent opt-out.
      if (!await safety.updateContact(contact, "confirmed")) continue;
      // A push failure must not prevent email delivery or count one person twice.
      const channels = [messenger(ctx).email(c.email!, message).then(() => true)];
      if (c.kind === "device" && c.contactUserId) {
        channels.push(messenger(ctx).push(c.contactUserId, { title: message.subject, body: message.text.split("\n")[0] }).then(n => n > 0));
      }
      const results = await Promise.allSettled(channels);
      if (results.some(r => r.status === "fulfilled" && r.value)) sent++;
      if (results.some(r => r.status === "rejected")) ctx.log.warn("Check-in channel unavailable", { kind: c.kind });
    } catch (err) {
      ctx.log.warn("Check-in alert delivery failed", { kind: c.kind, error: (err as Error).name });
    }
  }
  // Kept for a day (with the location) so a contact's question can be answered, then deleted.
  await safety.recordAlert(req.user.userId, at, { reason, location, sent, contacts: confirmed.length, expiresInS: ALERT_TTL_S });
  metric("CheckInAlerts", 1, { Reason: reason });
  ctx.log.info("Check-in alert", { reason, sent, contacts: confirmed.length });
  return ok({ sent, contacts: confirmed.length });
}

export const safetyRoutes: Route[] = [
  { method: "GET", path: "/v1/contacts", auth: true, handler: list },
  { method: "POST", path: "/v1/contacts", auth: true, handler: add },
  { method: "DELETE", path: "/v1/contacts/{contactId}", auth: true, handler: remove },
  { method: "POST", path: "/v1/contacts/invite", auth: true, handler: invite },
  { method: "POST", path: "/v1/contacts/join", auth: true, handler: join },
  { method: "POST", path: "/v1/checkin/alert", auth: true, handler: checkInAlert },
  { method: "GET", path: "/v1/contacts/confirm", auth: false, handler: confirm },
  { method: "GET", path: "/v1/contacts/stop", auth: false, handler: stop },
];
