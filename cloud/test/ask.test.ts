import { describe, expect, it } from "vitest";
import { engineFromEnv } from "../functions/app/ask";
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
