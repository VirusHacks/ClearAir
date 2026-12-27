/**
 * POST /v1/ask (public, throttled): Ask ClearAir. The answer comes from the
 * same trip planner and shelter data as /v1/trip and /v1/winter; the AI only
 * understands the question and phrases and speaks the answer (lib/ask).
 *
 * Keys: GEMINI_API_KEY / SARVAM_API_KEY in the environment (local dev server),
 * otherwise SecureString parameters named by ASK_GEMINI_KEY_PARAM and
 * ASK_SARVAM_KEY_PARAM. ASK_MODE=demo puts Claude on Bedrock and Sarvam first.
 *
 * The question, transcript and places are never logged: failures are logged
 * by step, provider, error name and HTTP status only.
 */
import { GetParametersCommand, SSMClient } from "@aws-sdk/client-ssm";
import { askConfigFromEnv, type AskConfig } from "../../../lib/ask/config";
import { askEngine } from "../../../lib/ask/engine";
import { askResponse } from "../../../lib/ask/handler";
import { ProviderError, type AskEngine } from "../../../lib/ask/providers/types";
import { tripResponse } from "../../../lib/plan/handler";
import { winterResponse } from "../../../lib/cold/handler";
import { HttpError } from "../shared/errors";
import { log, metric } from "../shared/log";
import type { AppContext } from "./context";
import { type ApiRequest, type Route, ok } from "./http";
import { tripDeps, winterDeps } from "./public";

const KEY_CACHE_MS = 15 * 60_000;
let cached: { at: number; engine: AskEngine } | null = null;
let ssm: SSMClient | null = null;

async function loadKeys(env: NodeJS.ProcessEnv): Promise<AskConfig["keys"]> {
  if (env.GEMINI_API_KEY || env.SARVAM_API_KEY) return { gemini: env.GEMINI_API_KEY, sarvam: env.SARVAM_API_KEY };
  const names = { gemini: env.ASK_GEMINI_KEY_PARAM?.trim(), sarvam: env.ASK_SARVAM_KEY_PARAM?.trim() };
  const wanted = Object.values(names).filter((n): n is string => !!n);
  if (!wanted.length) return {};
  ssm ??= new SSMClient({});
  const res = await ssm.send(new GetParametersCommand({ Names: wanted, WithDecryption: true }));
  const value = (n?: string) => (n ? res.Parameters?.find((p) => p.Name === n)?.Value?.trim() || undefined : undefined);
  // A missing key just leaves that provider out of the chain.
  for (const missing of res.InvalidParameters ?? []) log.warn("Ask key parameter not found; provider disabled", { parameter: missing });
  return { gemini: value(names.gemini), sarvam: value(names.sarvam) };
}

/** The providers, rebuilt when the cached keys expire so a rotated key is picked up. */
export async function engineFromEnv(env: NodeJS.ProcessEnv = process.env, now = Date.now()): Promise<AskEngine> {
  if (cached && now - cached.at < KEY_CACHE_MS) return cached.engine;
  const engine = askEngine(askConfigFromEnv(env, await loadKeys(env)));
  cached = { at: now, engine };
  return engine;
}

async function ask(req: ApiRequest, ctx: AppContext) {
  const engine = await engineFromEnv();
  const res = await askResponse(req.body, {
    now: ctx.clock(),
    engine,
    trip: (q) => tripResponse(q, tripDeps(ctx)),
    winter: (q) => winterResponse(q, winterDeps(ctx)),
    onError: (step, provider, err) => {
      ctx.log.warn("Ask step failed; trying the next provider", {
        step,
        provider,
        error: (err as Error)?.name ?? "Error",
        status: err instanceof ProviderError ? err.status : null,
      });
      metric("AskFallbacks", 1, { Step: step });
    },
  });
  if (res.status === 503) metric("AskUnavailable");
  if (res.status !== 200) throw new HttpError(res.status, res.body.error, res.status === 400 ? "validation" : undefined);
  const a = res.body;
  metric("AskAnswers", 1, { Intent: a.intent, ReplyBy: a.replyBy, Mode: a.mode, Spoken: a.heard === null ? "no" : "yes" });
  metric("AskServed");
  // Outside the free development mode, Gemini answering means Sarvam failed: the question went to Google.
  if (a.mode !== "free" && Object.values(a.engines).some((e) => e?.startsWith("Gemini"))) metric("AskBackupUsed");
  return ok(a);
}

export const askRoutes: Route[] = [{ method: "POST", path: "/v1/ask", auth: false, handler: ask }];
