import { afterEach, describe, expect, it } from "vitest";
import { randomUUID, createHmac } from "node:crypto";
import { configuredCatalogue } from "../src/billing/local-catalogue";
import { effectivePlan } from "../src/billing/entitlements.service";
import {
  signBilling,
  verifyBilling,
  requireLocalBilling,
} from "../src/billing/signature";
import {
  PolarAdapter,
  billingMode,
  verifyPolar,
  portalUrl,
  productMap,
} from "../src/billing/polar.adapter";
const keys = [
  "NODE_ENV",
  "BILLING_PROVIDER",
  "BILLING_WEBHOOK_SECRET",
  "POLAR_ACCESS_TOKEN",
  "POLAR_WEBHOOK_SECRET",
  "POLAR_PRODUCT_IDS",
  "BILLING_PRICES_JSON",
  "BILLING_LOCAL_PRICES_JSON",
  "BILLING_LIVE_PRICES_JSON",
] as const;
const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
afterEach(() => {
  for (const key of keys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});
describe("BE-13 provider policy and configuration", () => {
  it("selects env prices without conflating local and hosted modes", () => {
    process.env.NODE_ENV = "test";
    process.env.BILLING_PRICES_JSON = JSON.stringify({
      creator: { monthly: 900, yearly: 9000 },
    });
    process.env.BILLING_LOCAL_PRICES_JSON = JSON.stringify({
      creator: { monthly: 700, yearly: 7000 },
    });
    expect(configuredCatalogue().find((p) => p.id === "creator")?.monthly).toBe(
      700,
    );
    process.env.NODE_ENV = "production";
    process.env.BILLING_LIVE_PRICES_JSON = JSON.stringify({
      creator: { monthly: 1100, yearly: 11000 },
    });
    expect(configuredCatalogue().find((p) => p.id === "creator")?.monthly).toBe(
      1100,
    );
    process.env.BILLING_PROVIDER = "local";
    expect(billingMode()).toBe("unconfigured");
    expect(() => requireLocalBilling()).toThrow();
    process.env.BILLING_PROVIDER = "polar";
    delete process.env.POLAR_ACCESS_TOKEN;
    expect(billingMode()).toBe("unconfigured");
  });
  it("does not grant expired, unpaid or unverified entitlements", () => {
    const state = {
      planId: "business",
      providerVersion: 1n,
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 60000),
      graceEndsAt: null,
    };
    expect(effectivePlan(state)).toBe("business");
    expect(effectivePlan({ ...state, providerVersion: 0 })).toBe("free");
    expect(effectivePlan({ ...state, status: "unpaid" })).toBe("free");
    expect(effectivePlan({ ...state, currentPeriodEnd: new Date(0) })).toBe(
      "free",
    );
    expect(
      effectivePlan({
        ...state,
        status: "past_due",
        graceEndsAt: new Date(Date.now() + 1000),
      }),
    ).toBe("business");
    expect(
      effectivePlan({ ...state, status: "past_due", graceEndsAt: new Date(0) }),
    ).toBe("free");
  });
  it("binds local signatures to raw bytes and a bounded timestamp", () => {
    process.env.BILLING_WEBHOOK_SECRET =
      "local-unit-billing-signature-only".repeat(2);
    const raw = Buffer.from('{"test":true}');
    const signature = signBilling(raw);
    expect(() => verifyBilling(raw, signature)).not.toThrow();
    expect(() =>
      verifyBilling(Buffer.from(raw.toString() + " "), signature),
    ).toThrow();
    expect(() =>
      verifyBilling(raw, signBilling(raw, Math.floor(Date.now() / 1000) - 301)),
    ).toThrow();
  });
  it("validates Polar Standard Webhooks and rejects unsafe destinations and duplicate product IDs", () => {
    const secret = Buffer.from("local-unit-polar-signature-only-key"),
      id = randomUUID(),
      timestamp = String(Math.floor(Date.now() / 1000)),
      body = Buffer.from('{"type":"test"}');
    process.env.POLAR_WEBHOOK_SECRET = "whsec_" + secret.toString("base64");
    const headers = {
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature":
        "v1," +
        createHmac("sha256", secret)
          .update(id + "." + timestamp + ".")
          .update(body)
          .digest("base64"),
    };
    expect(verifyPolar(body, headers)).toBe(id);
    expect(() => verifyPolar(Buffer.from("{}"), headers)).toThrow();
    expect(() => portalUrl("https://polar.sh.attacker.test/steal")).toThrow();
    expect(() => portalUrl("http://127.0.0.1/pay")).toThrow();
    const product = randomUUID();
    process.env.POLAR_PRODUCT_IDS = JSON.stringify({
      business_monthly: product,
      creator_monthly: product,
    });
    expect(() => productMap()).toThrow();
  });
  it("rejects Polar catalogue price drift before creating checkout", async () => {
    const product = randomUUID(),
      workspace = randomUUID();
    process.env.POLAR_ACCESS_TOKEN = "local-price-fixture-only";
    process.env.POLAR_PRODUCT_IDS = JSON.stringify({
      creator_monthly: product,
    });
    const methods: string[] = [];
    const adapter = new PolarAdapter(async (_url, init) => {
      methods.push(init?.method ?? "GET");
      return Response.json({
        id: product,
        is_archived: false,
        recurring_interval: "month",
        prices: [
          {
            amount_type: "fixed",
            price_amount: 901,
            price_currency: "usd",
            is_archived: false,
          },
        ],
      });
    });
    await expect(
      adapter.checkout(workspace, "creator", "monthly", randomUUID(), {
        amount: 900,
        currency: "USD",
      }),
    ).rejects.toThrow(/pricing differs/);
    expect(methods).toEqual(["GET"]);
  });
});
