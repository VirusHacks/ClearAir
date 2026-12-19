/**
 * Delivery for winter check-in alerts and contact confirmations: SES email and
 * SNS push to a contact's ClearAir devices. In development and tests the
 * RecordingMessenger keeps everything in memory, so nothing is ever sent.
 * Neither ever logs an address or a message body.
 */
import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import type { UsersRepo } from "../repo/types";
import type { PushSender } from "./push";

export interface Email {
  subject: string;
  text: string;
  html: string;
}

export interface Messenger {
  email(to: string, m: Email): Promise<void>;
  /** Pushes to the account's active devices; returns how many accepted it. */
  push(userId: string, m: { title: string; body: string }): Promise<number>;
}

export class SesMessenger implements Messenger {
  private readonly from: string;
  private readonly ses: Pick<SESv2Client, "send">;
  private readonly pushSender?: PushSender;
  private readonly users?: UsersRepo;

  constructor(o: { from: string; ses?: Pick<SESv2Client, "send">; push?: PushSender; users?: UsersRepo }) {
    this.from = o.from;
    this.ses = o.ses ?? new SESv2Client({ maxAttempts: 2 });
    this.pushSender = o.push;
    this.users = o.users;
  }

  async email(to: string, m: Email) {
    await this.ses.send(
      new SendEmailCommand({
        FromEmailAddress: this.from,
        Destination: { ToAddresses: [to] },
        Content: { Simple: { Subject: { Data: m.subject, Charset: "UTF-8" }, Body: { Text: { Data: m.text, Charset: "UTF-8" }, Html: { Data: m.html, Charset: "UTF-8" } } } },
      }),
    );
  }

  async push(userId: string, m: { title: string; body: string }) {
    if (!this.pushSender || !this.users) return 0;
    const devices = (await this.users.listDevices(userId)).filter((d) => d.tokenStatus === "active" && d.endpointArn);
    const results = await Promise.all(devices.map((d) => this.pushSender!.sendText(d.endpointArn!, d, m)));
    return results.filter((r) => r.ok).length;
  }
}

export class RecordingMessenger implements Messenger {
  readonly outbox: { channel: "email" | "push"; to: string; subject?: string; text: string; html?: string; at: string }[] = [];
  async email(to: string, m: Email) {
    this.outbox.push({ channel: "email", to, subject: m.subject, text: m.text, html: m.html, at: new Date().toISOString() });
  }
  async push(userId: string, m: { title: string; body: string }) {
    this.outbox.push({ channel: "push", to: userId, subject: m.title, text: m.body, at: new Date().toISOString() });
    return 1;
  }
}
