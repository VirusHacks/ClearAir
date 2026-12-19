import { describe, expect, it, vi } from "vitest";
import { RecordingMessenger, SesMessenger } from "../functions/services/messenger";
import { MemoryUsersRepo } from "../functions/repo/memory";
import type { PushSender } from "../functions/services/push";

const msg = { subject: "ClearAir: Asha asked for help", text: "Asha pressed Send help.", html: "<p>Asha pressed Send help.</p>" };

describe("messengers", () => {
  it("sends one SES email from the configured address", async () => {
    const send = vi.fn(async () => ({ MessageId: "m1" }));
    const m = new SesMessenger({ from: "alerts@clearair.example", ses: { send } as never });
    await m.email("ravi@example.test", msg);
    expect(send).toHaveBeenCalledOnce();
    const input = (send.mock.calls[0] as unknown as [{ input: Record<string, unknown> }])[0].input as {
      FromEmailAddress: string; Destination: { ToAddresses: string[] }; Content: { Simple: { Subject: { Data: string } } };
    };
    expect(input.FromEmailAddress).toBe("alerts@clearair.example");
    expect(input.Destination.ToAddresses).toEqual(["ravi@example.test"]);
    expect(input.Content.Simple.Subject.Data).toBe(msg.subject);
  });

  it("pushes to every enabled device of a contact account and counts them", async () => {
    const users = new MemoryUsersRepo();
    const device = (id: string, tokenStatus: "active" | "invalid") => ({ userId: "u2", deviceId: id, platform: "iOS" as const, environment: "sandbox" as const, bundleId: null, token: "ab", endpointArn: `arn:${id}`, tokenStatus, updatedAt: "" });
    await users.putDevice(device("d1", "active"));
    await users.putDevice(device("d2", "invalid"));
    const sendText = vi.fn(async () => ({ ok: true as const, messageId: "x" }));
    const push = { sendText } as unknown as PushSender;
    const m = new SesMessenger({ from: "a@b.example", ses: { send: vi.fn() } as never, push, users });
    expect(await m.push("u2", { title: "ClearAir", body: "Asha asked for help" })).toBe(1);
    expect(sendText).toHaveBeenCalledWith("arn:d1", expect.objectContaining({ platform: "iOS" }), { title: "ClearAir", body: "Asha asked for help" });
  });

  it("records instead of sending in development and tests", async () => {
    const m = new RecordingMessenger();
    await m.email("ravi@example.test", msg);
    await m.push("u2", { title: "ClearAir", body: "x" });
    expect(m.outbox.map((o) => o.channel)).toEqual(["email", "push"]);
    expect(m.outbox[0]).toMatchObject({ to: "ravi@example.test", subject: msg.subject, text: msg.text });
  });
});
