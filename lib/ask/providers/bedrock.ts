/**
 * Claude on Amazon Bedrock (demo mode), through Anthropic's Bedrock SDK and the
 * account's own AWS credentials (IAM in Lambda, `aws login` locally). The
 * default India inference profile keeps questions in India. The SDK loads only
 * when demo mode is on, so the free path never pays for it.
 */
import type { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { ProviderError, type Thinker } from "./types";

type Sdk = { client: AnthropicBedrock; APIError: typeof import("@anthropic-ai/sdk").APIError };

export function bedrockThinker(model: string, region: string): Thinker {
  const name = `Claude on Amazon Bedrock (${model})`;
  let sdk: Promise<Sdk> | null = null;
  const load = () =>
    (sdk ??= Promise.all([import("@anthropic-ai/bedrock-sdk"), import("@anthropic-ai/sdk")]).then(([bedrock, core]) => ({
      // One retry: the next provider in the chain is the better fallback.
      client: new bedrock.AnthropicBedrock({ awsRegion: region, maxRetries: 1 }),
      APIError: core.APIError,
    })));

  async function run<T>(fn: (client: AnthropicBedrock) => Promise<T>): Promise<T> {
    const { client, APIError } = await load();
    try {
      return await fn(client);
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (err instanceof APIError) throw new ProviderError(name, err.status ?? null, `${name} HTTP ${err.status ?? "error"}`);
      throw new ProviderError(name, null, `${name} failed: ${(err as Error)?.name ?? "Error"}`);
    }
  }

  return {
    name,
    json: (system, user, schema, signal) =>
      run(async (client) => {
        const res = await client.messages.parse(
          {
            model,
            max_tokens: 1024,
            system,
            messages: [{ role: "user", content: user }],
            output_config: { effort: "low", format: jsonSchemaOutputFormat(schema as Parameters<typeof jsonSchemaOutputFormat>[0]) },
          },
          { signal },
        );
        if (res.stop_reason !== "end_turn" || res.parsed_output == null) throw new ProviderError(name, 200, `${name} stopped: ${res.stop_reason}`);
        return res.parsed_output as unknown;
      }),
    text: (system, user, signal) =>
      run(async (client) => {
        const res = await client.messages.create(
          { model, max_tokens: 1024, system, messages: [{ role: "user", content: user }], output_config: { effort: "low" } },
          { signal },
        );
        if (res.stop_reason !== "end_turn") throw new ProviderError(name, 200, `${name} stopped: ${res.stop_reason}`);
        return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
      }),
  };
}
