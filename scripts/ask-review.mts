/**
 * The offline review of Ask ClearAir: every test question in
 * lib/ask/eval/cases.ts goes through the real providers (ASK_MODE, default
 * "standard": Sarvam first), against fixed test data so the facts are known.
 * Rules grade each answer; a second model reviews each AI-worded reply against
 * its facts (Claude on Bedrock when the account allows it, Gemini otherwise).
 *
 *   npm run ask:review                       all cases
 *   npm run ask:review -- --group shelter    one group
 *   npm run ask:review -- --only sh-bait     ids containing this text
 *   npm run ask:review -- --no-review        rules only, no reviewer model
 *
 * Writes .cache/ask-review/<time>.md and .json and exits 1 when a threshold
 * fails. A full run makes about 190 Sarvam calls (about ₹5) plus free Gemini
 * reviews. Only invented test questions are used, never real users' questions.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { askConfigFromEnv } from "../lib/ask/config";
import { askEngine } from "../lib/ask/engine";
import { askResponse, type AskTrace } from "../lib/ask/handler";
import { REVIEW_CASES, type ReviewCase } from "../lib/ask/eval/cases";
import { SOUTH_VIEW } from "../lib/ask/eval/views";
import { gradeAnswer, parseReview, REVIEW_SCHEMA, REVIEW_SYSTEM, reportMarkdown, reviewUserMessage, summarize, type CaseResult } from "../lib/ask/eval/grade";
import { bedrockThinker } from "../lib/ask/providers/bedrock";
import { geminiThinker } from "../lib/ask/providers/gemini";
import { ProviderError, type Thinker } from "../lib/ask/providers/types";
import type { AskAnswer } from "../lib/ask/types";
import { winterFixture } from "../lib/cold/dev-fixture";
import { winterResponse } from "../lib/cold/handler";
import { WARM_PLACES } from "../lib/cold/warm";
import { fixtureSnapshot } from "../lib/plan/fixtures";
import { tripResponse } from "../lib/plan/handler";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const config = askConfigFromEnv(process.env, { gemini: process.env.GEMINI_API_KEY, sarvam: process.env.SARVAM_API_KEY });
const engine = askEngine(config);
if (!engine.think.length) {
  console.error("No provider keys: set SARVAM_API_KEY and/or GEMINI_API_KEY (see .env.example).");
  process.exit(2);
}

// The reviewer must differ from the writer: Claude first, then Gemini. One that
// refuses access (403, billing) is dropped for the rest of the run.
let reviewers: Thinker[] = args.includes("--no-review")
  ? []
  : [
      ...(process.env.ASK_REVIEW_BEDROCK === "0" ? [] : [bedrockThinker(config.bedrock.model, config.bedrock.region)]),
      ...(config.keys.gemini ? config.gemini.models.map((m) => geminiThinker(config.keys.gemini!, m)) : []),
    ];

async function review(question: string, facts: unknown, reply: string, lang: string): Promise<CaseResult["review"]> {
  for (const r of [...reviewers]) {
    try {
      const parsed = parseReview(await r.json(REVIEW_SYSTEM, reviewUserMessage(question, facts, reply, lang), REVIEW_SCHEMA as unknown as Record<string, unknown>, AbortSignal.timeout(20000)));
      if (parsed) return { ...parsed, by: r.name };
    } catch (err) {
      if (err instanceof ProviderError && (err.status === 403 || err.status === 400 || err.status === 404)) {
        console.warn(`  reviewer ${r.name} unavailable (HTTP ${err.status}); using the next one`);
        reviewers = reviewers.filter((x) => x !== r);
      }
    }
  }
  return { verdict: reviewers.length ? "error" : "skipped", problems: [], by: null };
}

const now = new Date();
const air = fixtureSnapshot("very-poor-fog", now);
const coldFixture = winterFixture({ fixture: "cold-wave" }, "development", now);
if (!coldFixture || "error" in coldFixture) throw new Error("winter fixture unavailable");
const cold: { snapshot: typeof air; shelters: typeof coldFixture.shelters } = coldFixture;
const test = { fixture: "review", label: "Test data, not a real reading" };

let cases: readonly ReviewCase[] = REVIEW_CASES;
if (flag("--group")) cases = cases.filter((c) => c.group === flag("--group"));
if (flag("--only")) cases = cases.filter((c) => c.id.includes(flag("--only")!));

/** Provider failures by step, provider and HTTP status: rate limits show up here. */
const failures = new Map<string, number>();

async function run(c: ReviewCase): Promise<CaseResult> {
  let trace: AskTrace | null = null;
  const started = Date.now();
  const res = await askResponse({ text: c.q, lang: c.lang ?? "en", speak: false, ...(c.view === "south" ? { view: SOUTH_VIEW } : {}) }, {
    now,
    engine,
    trip: (q) => tripResponse(q, { now, test, snapshot: async () => air }),
    winter: (q) => winterResponse(q, { now, test, snapshot: async () => cold.snapshot, shelters: async () => cold.shelters, warm: WARM_PLACES }),
    inspect: (t) => (trace = t),
    onError: (step, provider, err) => {
      const key = `${step} · ${provider} · ${err instanceof ProviderError ? `HTTP ${err.status ?? "network"}${err.status === 200 ? ` (${err.message.replace(/^.*?\) /, "")})` : ""}` : (err as Error)?.message ?? "error"}`;
      failures.set(key, (failures.get(key) ?? 0) + 1);
    },
  });
  const ms = Date.now() - started;
  if (res.status !== 200) return { id: c.id, group: c.group, ms, status: res.status, answer: null, refused: null, checks: [{ name: "answered", pass: false, detail: res.body.error }], review: { verdict: "skipped", problems: [], by: null } };
  const a = res.body as AskAnswer;
  const t = trace as AskTrace | null;
  const verdict = a.replyBy === "model" && t?.facts ? await review(c.q, t.facts, a.reply, a.lang) : { verdict: "fixed" as const, problems: [], by: null };
  return {
    id: c.id, group: c.group, ms, status: 200,
    answer: { intent: a.intent, lang: a.lang, reply: a.reply, replyBy: a.replyBy, engines: a.engines, card: a.card?.kind ?? null },
    refused: t?.refused ?? null,
    checks: gradeAnswer(c, a, now),
    review: verdict,
  };
}

/** A few at a time: polite to the providers and close to real use. */
async function pool<T, R>(items: readonly T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
      process.stdout.write(".");
    }
  }));
  process.stdout.write("\n");
  return out;
}

console.log(`Reviewing ${cases.length} questions · mode ${engine.mode} · writer ${engine.think[0].name} · reviewer ${reviewers[0]?.name ?? "none"}`);
// One at a time by default: providers rate-limit bursts (Sarvam, and Google's free tier per minute).
const results = await pool(cases, Number(flag("--concurrency") ?? 1), run);
if (failures.size) {
  console.log("Provider failures (the next provider was tried):");
  for (const [k, n] of [...failures].sort((a, b) => b[1] - a[1])) console.log(`  ${n} × ${k}`);
}
const summary = summarize(results);
const startedAt = now.toISOString().replace(/\.\d+Z$/, "Z");
const md = reportMarkdown(results, summary, { startedAt, mode: engine.mode, reviewer: results.find((r) => r.review.by)?.review.by ?? null });
const dir = join(process.cwd(), ".cache/ask-review");
mkdirSync(dir, { recursive: true });
const stamp = startedAt.replace(/[:]/g, "").replace("T", "-").slice(0, 15);
writeFileSync(join(dir, `${stamp}.md`), md);
writeFileSync(join(dir, `${stamp}.json`), JSON.stringify({ startedAt, mode: engine.mode, summary, providerFailures: Object.fromEntries(failures), results }, null, 1));
console.log(md.split("## Cases to look at")[0]);
console.log(`Full report: .cache/ask-review/${stamp}.md`);
process.exit(summary.pass || args.includes("--no-fail") ? 0 : 1);
