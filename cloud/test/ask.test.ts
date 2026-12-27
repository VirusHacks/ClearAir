import { describe, expect, it } from "vitest";
import { askRoutes, engineFromEnv } from "../functions/app/ask";
import { s3SpeechCache } from "../functions/repo/speech-cache";
import { lambdaHandler, ok, type Route } from "../functions/app/http";
import { makeWorld } from "./support";

const echo: Route[] = [{ method: "POST", path: "/v1/echo", auth: false, handler: async (req) => ok({ size: JSON.stringify(req.body).length }) }];
const event = (body: string) =>
  ({
    rawPath: "/v1/echo",
    headers: {},
    body,
    isBase64Encoded: false,
    requestContext: { requestId: "req-12345678", http: { method: "POST", sourceIp: "127.0.0.1" } },
  }) as unknown as Parameters<ReturnType<typeof lambdaHandler>>[0];
const big = JSON.stringify({ audio: "A".repeat(200_000) });

describe("Ask ClearAir on Lambda", () => {
  it("keeps the 16 KB body limit everywhere except where a function raises it", async () => {
    const { ctx } = makeWorld();
    const strict = lambdaHandler(echo, () => ctx);
    const roomy = lambdaHandler(echo, () => ctx, { maxBodyBytes: 1_200_000 });
    expect(((await strict(event(big))) as { statusCode: number }).statusCode).toBe(413);
    expect(((await roomy(event(big))) as { statusCode: number }).statusCode).toBe(200);
  });

  it("builds the free engine from local keys, and the demo engine with Bedrock first", async () => {
    const free = await engineFromEnv({ GEMINI_API_KEY: "g", ASK_MODE: "free" }, 0);
    expect(free.mode).toBe("free");
    expect(free.think.map((p) => p.name)).toEqual(["Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    // The cache holds for 15 minutes, so a later time rebuilds.
    const demo = await engineFromEnv({ GEMINI_API_KEY: "g", SARVAM_API_KEY: "s", ASK_MODE: "demo" }, 16 * 60_000);
    expect(demo.think[0].name).toMatch(/^Claude on Amazon Bedrock/);
    expect(demo.listen[0].name).toBe("Sarvam (saaras:v4)");
  });
});

describe("Spoken warnings on Lambda", () => {
  it("refuses to read text sent by the caller", async () => {
    const { ctx } = makeWorld();
    const speak = askRoutes.find((r) => r.path === "/v1/speak")!;
    await expect(speak.handler({ body: { kind: "cold", district: "south-delhi", text: "hello" } } as never, ctx)).rejects.toMatchObject({ status: 400 });
  });

  it("keeps recordings in S3 under speech/<hash>.wav, with the engine and nothing else", async () => {
    const sent: { input: Record<string, unknown>; name: string }[] = [];
    const store = new Map<string, Uint8Array>();
    const fake = {
      send: async (cmd: { constructor: { name: string }; input: Record<string, unknown> }) => {
        sent.push({ input: cmd.input, name: cmd.constructor.name });
        if (cmd.constructor.name === "PutObjectCommand") {
          store.set(cmd.input.Key as string, cmd.input.Body as Uint8Array);
          return {};
        }
        const body = store.get(cmd.input.Key as string);
        if (!body) throw Object.assign(new Error("missing"), { name: "NoSuchKey" });
        return { Body: { transformToByteArray: async () => body }, Metadata: { engine: "Sarvam (bulbul:v3)" } };
      },
    };
    const cache = s3SpeechCache("bucket", fake as never);
    expect(await cache.get("abc")).toBeNull();
    await cache.put("abc", { wav: new Uint8Array([1, 2, 3]), engine: "Sarvam (bulbul:v3)" });
    expect(await cache.get("abc")).toEqual({ wav: new Uint8Array([1, 2, 3]), engine: "Sarvam (bulbul:v3)" });
    const put = sent.find((s) => s.name === "PutObjectCommand")!.input;
    expect(put).toMatchObject({ Bucket: "bucket", Key: "speech/abc.wav", ContentType: "audio/wav", Metadata: { engine: "Sarvam (bulbul:v3)" } });
  });
});
