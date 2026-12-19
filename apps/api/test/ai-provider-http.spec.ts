import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiProviderAdapter } from "../src/authoring/ai-provider.adapter";
import { UniversalWidgetConfigSchema } from "../src/widgets/universal-widget.schema";
describe("Real SDK structured AI transport with an isolated loopback provider", () => {
  let server: Server,
    invalid = false,
    calls = 0;
  const keys = [
    "AI_PROVIDER",
    "AI_MODEL",
    "AI_API_KEY",
    "AI_BASE_URL",
    "ALLOW_LOCAL_AI",
  ];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));
  beforeAll(async () => {
    server = createServer(async (req, res) => {
      for await (const _chunk of req) {
        void _chunk;
      }
      calls++;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: "local-fixture",
          object: "chat.completion",
          created: 1,
          model: "local-test",
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: JSON.stringify(
                  invalid
                    ? { unexpected: true }
                    : {
                        clarificationQuestions: [],
                        recommendedTitle: "Reviewed test draft",
                        recommendedSlug: "reviewed-test-draft",
                        draftConfig: UniversalWidgetConfigSchema.parse({
                          fields: [
                            {
                              id: "quantity",
                              label: "Quantity",
                              type: "number",
                              defaultValue: 10,
                            },
                          ],
                          pricing: {
                            mode: "per_unit",
                            unitFieldId: "quantity",
                            unitRate: 2,
                            baseFee: 0,
                          },
                        }),
                      },
                ),
              },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 30, completion_tokens: 50, total_tokens: 80 },
        }),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const port = (server.address() as AddressInfo).port;
    Object.assign(process.env, {
      AI_PROVIDER: "openai",
      AI_MODEL: "local-test",
      AI_API_KEY: "local-sdk-fixture-key",
      AI_BASE_URL: "http://127.0.0.1:" + port + "/v1",
      ALLOW_LOCAL_AI: "true",
    });
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  it("validates actual HTTP model output and rejects malformed structures with bounded retries", async () => {
    const adapter = new AiProviderAdapter();
    const output = await adapter.generateDraft({
      prompt: "Use confirmed rates only",
      currency: "USD",
      answers: {},
    });
    expect(output.draftConfig.pricing.unitRate).toBe(2);
    expect(output.inputTokens).toBe(30);
    expect(output.outputTokens).toBe(50);
    expect(output.model).toBe("local-test");
    invalid = true;
    const before = calls;
    await expect(
      adapter.generateDraft({ prompt: "test", currency: "USD", answers: {} }),
    ).rejects.toThrow();
    expect(calls - before).toBeLessThanOrEqual(2);
  }, 30000);
  it("returns unavailable when credentials are absent instead of inventing generated content", async () => {
    delete process.env.AI_API_KEY;
    await expect(
      new AiProviderAdapter().generateDraft({
        prompt: "test",
        currency: "USD",
        answers: {},
      }),
    ).rejects.toThrow("Configure an AI provider");
  });
});
