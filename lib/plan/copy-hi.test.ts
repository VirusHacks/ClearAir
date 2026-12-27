import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dropsTripAdvice } from "../ask/verify";
import { tripFacts, tripReply } from "../ask/facts";
import { tripWarning } from "../speak/warnings";
import { answerText } from "./copy";
import type { TripMode } from "./config";
import { CP, DEV_FIXTURES, NOW, fixtureSnapshot } from "./fixtures";
import { DELHI_METRO } from "./metro";
import { planTrip } from "./trip";

const GATE = { lat: 28.613, lon: 77.229 };
const CASES = DEV_FIXTURES.flatMap((fixture) => [
  { name: `${fixture}, metro now`, fixture, mode: "metro" as TripMode, later: 0, school: false },
  { name: `${fixture}, walk in 3 h`, fixture, mode: "walk" as TripMode, later: 3, school: false },
  { name: `${fixture}, school by auto`, fixture, mode: "auto" as TripMode, later: 0, school: true },
]);

/** Names and units that stay in Latin letters in Hindi. */
const ALLOWED = /\b(AQI|N95|PE|GRAP|CAMS|PM2\.5|Amazon Location Service|IST)\b/g;
const stray = (s: string) => s.replace(ALLOWED, "").match(/[A-Za-z]{2,}/g) ?? [];

describe("Hindi trip answers", () => {
  it.each(CASES)("contain no English sentence: $name", async ({ fixture, mode, later, school }) => {
    const a = await planTrip({
      from: CP, to: GATE, mode, now: NOW, leaveAt: new Date(NOW.getTime() + later * 3600_000),
      purpose: school ? "school" : undefined, snapshot: fixtureSnapshot(fixture, NOW), metro: DELHI_METRO,
    } as never);
    const t = answerText(a, "hi");
    expect(t).toBe(a.hi);
    expect(t.actions).toHaveLength(a.actions.length);
    expect(stray([t.headline, ...t.actions, t.fog, t.evidence, ...t.reasons, t.school?.text, t.school?.note].join(" "))).toEqual([]);
    expect(stray(tripWarning(a, "hi"))).toEqual([]);
    const from = { name: "Rajiv Chowk", kind: "metro" as const, point: a.trip.from };
    const to = { name: "India Gate", kind: "landmark" as const, point: a.trip.to };
    const reply = tripReply(tripFacts(a, from, to, "hi"), a.trip.mode, "hi");
    expect(reply).toMatch(/^राजीव चौक से इंडिया गेट/);
    expect(stray(reply)).toEqual([]);
  });
});

describe("AI wording of a Hindi trip", () => {
  const facts = { air: "रास्ते में हवा खराब रहेगी (शाम 6:30 बजे का पूर्वानुमान)", actions: ["20 मिनट पैदल चलते समय N95 मास्क पहनें"], leave: "शाम 6:30 बजे" };
  it.each([
    ["everything kept", "शाम 6:30 बजे हवा ख़राब रहेगी, N95 मास्क पहनें।", false],
    ["air made worse", "शाम 6:30 बजे हवा बहुत खराब रहेगी, N95 मास्क पहनें।", true],
    ["air dropped", "शाम 6:30 बजे N95 मास्क पहनें।", true],
    ["mask dropped", "शाम 6:30 बजे हवा खराब रहेगी।", true],
    ["hour dropped", "हवा खराब रहेगी, N95 मास्क पहनें।", true],
  ])("%s", (_n, reply, dropped) => expect(dropsTripAdvice(reply, facts)).toBe(dropped));
});

it("sends every old map link to the app's Map tab", () => {
  expect(readFileSync("next.config.ts", "utf8")).toMatch(/"\/simulation", "\/map", "\/map\/mumbai"\]/);
});
