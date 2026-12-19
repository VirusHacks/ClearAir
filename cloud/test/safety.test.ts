import { describe, expect, it } from "vitest";
import { alertMessage, canAlert, newContactToken, normalizeEmail, parseContactToken, tokenMatches, type CheckInAlert } from "../functions/domain/safety";

const NOW = new Date("2026-12-19T17:00:00Z"); // 10:30 pm IST
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();

describe("contact tokens", () => {
  it("round-trips and rejects a tampered or garbled token", () => {
    const { token, hash } = newContactToken("user-1", "c-1");
    const parsed = parseContactToken(token)!;
    expect(parsed).toMatchObject({ userId: "user-1", contactId: "c-1" });
    expect(tokenMatches(parsed.secret, hash)).toBe(true);
    expect(tokenMatches(parsed.secret.slice(0, -1) + (parsed.secret.endsWith("a") ? "b" : "a"), hash)).toBe(false);
    for (const bad of ["", "garbage", "a.b", "...", `${token}.extra`]) expect(parseContactToken(bad)).toBeNull();
  });

  it("normalises email addresses and refuses anything else", () => {
    expect(normalizeEmail("  Asha@Example.COM ")).toBe("asha@example.com");
    for (const bad of [undefined, 5, "nope", "a@b", `${"x".repeat(250)}@example.com`]) expect(() => normalizeEmail(bad)).toThrow();
  });
});

describe("alert rate limit", () => {
  it("allows one alert per 10 minutes and six a day", () => {
    expect(canAlert([], NOW)).toEqual({ ok: true });
    expect(canAlert([ago(5)], NOW)).toEqual({ ok: false, retryAfterS: 300 });
    expect(canAlert([ago(11)], NOW)).toEqual({ ok: true });
    const six = [ago(20), ago(60), ago(120), ago(240), ago(480), ago(900)];
    expect(canAlert(six, NOW).ok).toBe(false);
    expect(canAlert([...six.slice(0, 5), ago(25 * 60)], NOW)).toEqual({ ok: true });
  });
});

describe("alert text", () => {
  const alert: CheckInAlert = {
    wearer: "Asha", reason: "no-movement", at: NOW.toISOString(),
    location: { lat: 28.61324, lon: 77.22951, accuracyM: 12 }, feelsLikeC: 3.4, heartRateBpm: 112,
    stopUrl: "https://example.test/v1/contacts/stop?token=t",
  };

  it("states only facts: who, when, why, where, the cold and the helplines", () => {
    const m = alertMessage(alert, "en");
    expect(m.subject).toBe("ClearAir: Asha didn't answer a check-in");
    for (const part of ["Asha", "10:30 pm IST", "https://maps.google.com/?q=28.61324,77.22951", "about 12 m", "Feels like 3 °C", "14461", "112", "Heart rate at the time: 112 bpm", alert.stopUrl]) {
      expect(m.text).toContain(part);
    }
    expect(m.html).toContain("https://maps.google.com/?q=28.61324,77.22951");
    expect(`${m.text} ${m.html}`).not.toMatch(/hypothermia|safe|healthy|diagnos|@/i);
  });

  it("says when the location is unknown, and covers the other reasons and Hindi", () => {
    expect(alertMessage({ ...alert, location: null, heartRateBpm: null }, "en").text).toContain("Location unavailable");
    expect(alertMessage({ ...alert, reason: "manual" }, "en").subject).toBe("ClearAir: Asha asked for help");
    expect(alertMessage({ ...alert, reason: "fall" }, "en").subject).toBe("ClearAir: Asha may have fallen and didn't answer");
    expect(alertMessage(alert, "hi").subject).toBeTruthy();
    expect(alertMessage({ ...alert, location: null, heartRateBpm: null }, "en").text).not.toContain("Heart rate");
  });
});
