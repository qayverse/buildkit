import { describe, it, expect, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import {
  factsOf,
  normalizeProfile,
  effectiveProfile,
  resolveBusinessFacts,
  preserveManualOverrides,
} from "../src/business/facts";
import { UniversalWidgetConfigSchema } from "../src/widgets/universal-widget.schema";
import { webhookUrl, resolveWebhook } from "../src/business/webhook-transport";
import { encryptSecret, decryptSecret } from "../src/business/secrets";
describe("BE-12 facts precedence and safe integrations", () => {
  afterEach(() => {
    delete process.env.ALLOW_LOCAL_WEBHOOKS;
  });
  it("owns fact provenance and retains versions for unchanged values", () => {
    const user = randomUUID();
    const first = normalizeProfile(
      {
        facts: [
          {
            key: "rate",
            value: 2,
            confirmed: true,
            source: "untrusted",
            version: 999,
          },
        ],
      },
      {},
      user,
    );
    expect(factsOf(first)[0]).toMatchObject({
      source: "manual",
      version: 1,
      actorUserId: user,
    });
    const same = normalizeProfile(
      { facts: [{ key: "rate", value: 2, confirmed: true }] },
      first,
      user,
    );
    expect(factsOf(same)[0]).toEqual(factsOf(first)[0]);
    const changed = normalizeProfile(
      { facts: [{ key: "rate", value: 3, confirmed: false }] },
      first,
      user,
    );
    expect(factsOf(changed)[0]?.version).toBe(2);
    expect(effectiveProfile(changed)).not.toHaveProperty("rate");
    expect(() =>
      normalizeProfile(
        { facts: [{ key: "constructor", value: 2, confirmed: true }] },
        {},
        user,
      ),
    ).toThrow();
  });
  it("resolves override above confirmed fact above template and preserves builder edits", () => {
    const profile = normalizeProfile(
      { facts: [{ key: "rate", value: 4, confirmed: true }] },
      {},
      randomUUID(),
    );
    const config = UniversalWidgetConfigSchema.parse({
      pricing: { unitRate: 1 },
    });
    const linked = resolveBusinessFacts(config, "printing-quote", profile, {
      bindings: { "pricing.unitRate": "rate" },
      overrides: {},
    });
    expect(linked.config.pricing.unitRate).toBe(4);
    const edited = UniversalWidgetConfigSchema.parse({
      ...linked.config,
      pricing: { ...linked.config.pricing, unitRate: 9 },
    });
    const metadata = preserveManualOverrides(
      linked.config,
      edited,
      linked.metadata,
    );
    expect(
      resolveBusinessFacts(edited, "printing-quote", profile, metadata).config
        .pricing.unitRate,
    ).toBe(9);
    const fallback = resolveBusinessFacts(
      config,
      "printing-quote",
      {},
      linked.metadata,
    );
    expect(fallback.metadata.appliedVersions.rate).toBe(0);
  });
  it("rejects private, reserved, credentialed and non-HTTPS destinations", async () => {
    expect(() => webhookUrl("http://example.com/hook")).toThrow();
    expect(() => webhookUrl("https://user:pass@example.com/hook")).toThrow();
    for (const url of [
      "https://10.1.2.3/hook",
      "https://169.254.169.254/latest",
      "https://[::1]/hook",
      "https://[2001:db8::1]/hook",
      "https://192.0.2.1/hook",
    ])
      await expect(resolveWebhook(url)).rejects.toThrow();
    process.env.ALLOW_LOCAL_WEBHOOKS = "true";
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    expect(() => webhookUrl("http://127.0.0.1/hook")).toThrow();
    process.env.NODE_ENV = previous;
  });
  it("encrypts secrets with authenticated purpose separation", () => {
    const previous = process.env.NOTIFICATION_SIGNING_KEY;
    process.env.NOTIFICATION_SIGNING_KEY = "local-unit-key-".repeat(4);
    try {
      const secret = encryptSecret("only-once", "webhook-secret");
      expect(secret).not.toContain("only-once");
      expect(decryptSecret(secret, "webhook-secret")).toBe("only-once");
      expect(() => decryptSecret(secret, "team-invitation")).toThrow();
    } finally {
      if (previous === undefined) delete process.env.NOTIFICATION_SIGNING_KEY;
      else process.env.NOTIFICATION_SIGNING_KEY = previous;
    }
  });
});
