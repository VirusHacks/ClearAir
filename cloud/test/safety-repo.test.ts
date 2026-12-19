import { describe, expect, it } from "vitest";
import { MemorySafetyRepo } from "../functions/repo/memory";
import type { ContactRecord } from "../functions/repo/types";

const contact = (id: string, status: ContactRecord["status"] = "pending"): ContactRecord => ({
  userId: "u1", contactId: id, kind: "email", email: `${id}@example.test`, label: id, status, tokenHash: "h", createdAt: "2026-12-19T10:00:00.000Z",
});

describe("safety storage", () => {
  it("keeps a user's contacts and their status", async () => {
    const r = new MemorySafetyRepo();
    await r.putContact(contact("a"));
    await r.putContact(contact("b", "confirmed"));
    await r.putContact({ ...contact("a"), status: "confirmed" });
    expect((await r.listContacts("u1")).map((c) => [c.contactId, c.status])).toEqual([["a", "confirmed"], ["b", "confirmed"]]);
    expect(await r.getContact("u1", "b")).toMatchObject({ status: "confirmed" });
    await r.removeContact("u1", "a");
    expect(await r.listContacts("u1")).toHaveLength(1);
    expect(await r.listContacts("u2")).toEqual([]);
  });

  it("records alerts with a 24-hour expiry and reads back only recent ones", async () => {
    const r = new MemorySafetyRepo();
    await r.recordAlert("u1", "2026-12-18T10:00:00.000Z", { reason: "manual" });
    await r.recordAlert("u1", "2026-12-19T10:00:00.000Z", { reason: "manual" });
    expect(await r.recentAlerts("u1", new Date("2026-12-19T00:00:00Z"))).toEqual(["2026-12-19T10:00:00.000Z"]);
    expect(r.alerts.get("u1|2026-12-19T10:00:00.000Z")?.expiresAt).toBe(Date.parse("2026-12-20T10:00:00.000Z") / 1000);
  });

  it("issues single-use invite codes that expire", async () => {
    const r = new MemorySafetyRepo();
    await r.putInvite("ABC123", "u1", new Date("2026-12-20T10:00:00Z"));
    expect(await r.takeInvite("ABC123", new Date("2026-12-19T10:00:00Z"))).toBe("u1");
    expect(await r.takeInvite("ABC123", new Date("2026-12-19T10:00:00Z"))).toBeNull();
    await r.putInvite("OLD000", "u1", new Date("2026-12-18T10:00:00Z"));
    expect(await r.takeInvite("OLD000", new Date("2026-12-19T10:00:00Z"))).toBeNull();
  });
});
