import { describe, expect, it, vi } from "vitest";
import { MemorySafetyRepo } from "../functions/repo/memory";
import { RecordingMessenger } from "../functions/services/messenger";
import { makeWorld } from "./support";

const ALERT = {
  wearer: "Asha", reason: "no-movement", at: "2026-11-14T09:30:00.000Z",
  location: { lat: 28.61324, lon: 77.22951, accuracyM: 12 }, feelsLikeC: 3.4, heartRateBpm: null,
};

function world() {
  const w = makeWorld();
  const safety = new MemorySafetyRepo();
  const messenger = new RecordingMessenger();
  w.ctx.safety = safety;
  w.ctx.messenger = messenger;
  const host = { host: "api.example.test" };
  const linkFrom = (text: string, path: string) => new URL(text.match(new RegExp(`https://api\\.example\\.test${path}\\?token=[^\\s"<]+`))![0]);
  const add = async (email: string) => {
    const res = await w.call("POST", "/v1/contacts", { body: { email, label: email.split("@")[0] }, headers: host });
    expect(res.status).toBe(201);
    return linkFrom(messenger.outbox.at(-1)!.text, "/v1/contacts/confirm");
  };
  const open = (url: URL) => w.call("GET", `${url.pathname}${url.search}`, { user: null, headers: host });
  const alert = (body: unknown = ALERT) => w.call("POST", "/v1/checkin/alert", { body, headers: host, user: { ...w.user("alice"), clientId: "watch" } });
  return { w, safety, messenger, add, open, alert, linkFrom };
}

describe("emergency contacts", () => {
  it("emails a confirm link once and sends nothing else until confirmed", async () => {
    const { messenger, add } = world();
    await add("ravi@example.test");
    expect(messenger.outbox).toHaveLength(1);
    expect(messenger.outbox[0]).toMatchObject({ channel: "email", to: "ravi@example.test" });
    expect(messenger.outbox[0].subject).toMatch(/emergency contact/i);
  });

  it("lists contacts without their link secrets, and caps them at five", async () => {
    const { w, add } = world();
    for (const n of [1, 2, 3, 4, 5]) await add(`c${n}@example.test`);
    const list = await w.call("GET", "/v1/contacts");
    expect((list.body as { contacts: { status: string }[] }).contacts).toHaveLength(5);
    expect(JSON.stringify(list.body)).not.toMatch(/tokenHash/);
    expect((await w.call("POST", "/v1/contacts", { body: { email: "c6@example.test" } })).status).toBe(400);
  });

  it("alerts only confirmed contacts, and never one who stopped alerts", async () => {
    const { messenger, add, open, alert, linkFrom } = world();
    const confirmRavi = await add("ravi@example.test");
    await add("pending@example.test");
    const confirmMeera = await add("meera@example.test");
    expect((await open(confirmRavi)).status).toBe(200);
    expect((await open(confirmRavi)).status).toBe(200);
    await open(confirmMeera);
    const meeraStop = linkFrom(messenger.outbox.filter((o) => o.to === "meera@example.test").at(-1)!.text, "/v1/contacts/stop");
    expect((await open(meeraStop)).status).toBe(200);
    expect((await open(confirmMeera)).status).toBe(400);
    messenger.outbox.length = 0;
    const res = await alert();
    expect(res.body).toEqual({ sent: 1, contacts: 1 });
    expect(messenger.outbox.map((o) => o.to)).toEqual(["ravi@example.test"]);
    expect(messenger.outbox[0].subject).toBe("ClearAir: Asha didn't answer a check-in");
  });

  it("keeps a stop requested during delivery, even after the message finishes", async () => {
    const { safety, messenger, add, open, alert, linkFrom } = world();
    await open(await add("ravi@example.test"));
    const stop = linkFrom(messenger.outbox[0].text, "/v1/contacts/stop");
    vi.spyOn(messenger, "email").mockImplementationOnce(async () => {
      expect((await open(stop)).status).toBe(200);
    });
    expect((await alert()).body).toEqual({ sent: 1, contacts: 1 });
    expect([...safety.contacts.values()][0].status).toBe("stopped");
  });

  it("refuses a garbled link without saying whether a contact exists", async () => {
    const { open } = world();
    const res = await open(new URL("https://api.example.test/v1/contacts/confirm?token=nonsense"));
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/not found|no such|exist/i);
  });
});

describe("check-in alerts", () => {
  it("names an unnamed wearer plainly instead of echoing a placeholder", async () => {
    const { add, open, alert, messenger } = world();
    await open(await add("ravi@example.test"));
    await alert({ ...ALERT, wearer: "" });
    expect(messenger.outbox.at(-1)!.subject).toBe("ClearAir: A ClearAir user didn't answer a check-in");
    expect(messenger.outbox.at(-1)!.text).toContain("because A ClearAir user added you");
  });

  it("rate-limits a second alert within ten minutes and sends nothing for it", async () => {
    const { add, open, alert, messenger } = world();
    await open(await add("ravi@example.test"));
    expect((await alert()).status).toBe(200);
    messenger.outbox.length = 0;
    const again = await alert();
    expect(again.status).toBe(429);
    expect(messenger.outbox).toHaveLength(0);
  });

  it("answers sent 0 without contacts, keeps the alert for 24 hours and logs no address or location", async () => {
    const { w, safety, alert } = world();
    const warn = vi.spyOn(w.ctx.log, "info");
    expect((await alert()).body).toEqual({ sent: 0, contacts: 0 });
    const stored = [...safety.alerts.values()][0];
    expect(stored.expiresAt - Date.parse(stored.at) / 1000).toBe(86_400);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/@|28\.61|77\.22/);
  });

  it("needs a signed-in watch and a valid body", async () => {
    const { w, alert } = world();
    expect((await w.call("POST", "/v1/checkin/alert", { body: ALERT, user: null })).status).toBe(401);
    expect((await w.call("POST", "/v1/checkin/alert", { body: ALERT })).status).toBe(403);
    expect((await w.call("POST", "/v1/checkin/alert", { body: ALERT, user: { ...w.user("alice"), clientId: "web" } })).status).toBe(403);
    expect((await alert({ ...ALERT, reason: "bored" })).status).toBe(400);
    expect((await alert({ ...ALERT, location: { lat: 95, lon: 77 } })).status).toBe(400);
  });

  it("pushes to a ClearAir account that joined with an invite code", async () => {
    const { w, alert, messenger, linkFrom, open } = world();
    const invite = await w.call("POST", "/v1/contacts/invite");
    const code = (invite.body as { code: string }).code;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    const joined = await w.call("POST", "/v1/contacts/join", { headers: { host: "api.example.test" }, body: { code }, user: w.user("ravi") });
    expect(joined.status).toBe(200);
    expect((await w.call("POST", "/v1/contacts/join", { body: { code }, user: w.user("ravi") })).status).toBe(400);
    expect((await alert()).body).toEqual({ sent: 0, contacts: 0 });
    expect(messenger.outbox).toHaveLength(1);
    expect(messenger.outbox[0].channel).toBe("email");
    await open(linkFrom(messenger.outbox[0].text, "/v1/contacts/confirm"));
    w.advance(601);
    expect((await alert()).body).toEqual({ sent: 1, contacts: 1 });
    expect(messenger.outbox.at(-2)).toMatchObject({ channel: "email", to: "ravi@example.com" });
    expect(messenger.outbox.at(-1)).toMatchObject({ channel: "push", to: "ravi" });
    await open(linkFrom(messenger.outbox.at(-2)!.text, "/v1/contacts/stop"));
    w.advance(601);
    expect((await alert()).body).toEqual({ sent: 0, contacts: 0 });
  });
});
