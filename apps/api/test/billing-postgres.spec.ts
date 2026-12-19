import { randomUUID, createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { Client } from "pg";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/main";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { AiProviderAdapter } from "../src/authoring/ai-provider.adapter";
import { FixtureAiProviderAdapter } from "./helpers/fixture-ai.adapter";
import { PolarAdapter } from "../src/billing/polar.adapter";
import { signBilling } from "../src/billing/signature";

describe.skipIf(process.env.FOUNDATION_DB_TESTS !== "true")(
  "BE-13 real billing, entitlements and signed providers",
  () => {
    const owner = randomUUID(),
      other = randomUUID(),
      analyst = randomUUID(),
      invited = randomUUID();
    let app: INestApplication,
      admin: Client,
      workspace: string,
      server: Server,
      fixtureOrigin: string;
    let providerState: Record<string, unknown> = {};
    const providerCalls: {
      path: string;
      method: string;
      body: Record<string, unknown>;
    }[] = [];
    const saved = {
      provider: process.env.BILLING_PROVIDER,
      enabled: process.env.RATE_LIMIT_ENABLED,
      token: process.env.POLAR_ACCESS_TOKEN,
      products: process.env.POLAR_PRODUCT_IDS,
      secret: process.env.POLAR_WEBHOOK_SECRET,
    };
    const auth = (user = owner) => "Bearer " + user;
    const base = () => "/api/v1/workspaces/" + workspace;
    const get = () =>
      request(app.getHttpServer())
        .get(base() + "/billing")
        .set("Authorization", auth());
    async function action(
      action: string,
      planId?: string,
      outcome = "success",
    ) {
      const current = await get();
      expect(current.status, JSON.stringify(current.body)).toBe(200);
      const opened = await request(app.getHttpServer())
        .post(base() + "/billing")
        .set("Authorization", auth())
        .set("If-Match", current.body.revision)
        .set("Idempotency-Key", randomUUID())
        .send({ action, planId, interval: "monthly" });
      expect(opened.status, JSON.stringify(opened.body)).toBe(200);
      const settled = await request(app.getHttpServer())
        .post(
          base() +
            "/billing/sessions/" +
            opened.body.localSessionId +
            "/complete",
        )
        .set("Authorization", auth())
        .send({ outcome });
      expect(settled.status, JSON.stringify(settled.body)).toBe(200);
      return settled;
    }
    async function newTool(name: string) {
      return request(app.getHttpServer())
        .post(base() + "/widgets")
        .set("Authorization", auth())
        .send({
          source: "template",
          templateId: "printing-quote",
          name,
          slug: "billing-tool-" + randomUUID(),
        });
    }
    beforeAll(async () => {
      const url = new URL(process.env.DIRECT_URL ?? "");
      if (url.hostname !== "127.0.0.1" || url.pathname !== "/buildkit_local")
        throw Error("Isolated local DB required");
      process.env.BILLING_PROVIDER = "local";
      process.env.RATE_LIMIT_ENABLED = "false";
      admin = new Client({ connectionString: process.env.DIRECT_URL });
      await admin.connect();
      server = createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (part) => chunks.push(Buffer.from(part)));
        req.on("end", () => {
          const body = chunks.length
            ? JSON.parse(Buffer.concat(chunks).toString())
            : {};
          providerCalls.push({
            path: req.url ?? "",
            method: req.method ?? "",
            body,
          });
          res.setHeader("Content-Type", "application/json");
          if (req.url?.startsWith("/v1/subscriptions/")) {
            res.end(JSON.stringify(providerState));
          } else if (req.url?.startsWith("/v1/products/")) {
            res.end(
              JSON.stringify({
                id: req.url.split("/").at(-1),
                is_archived: false,
                recurring_interval: "month",
                prices: [
                  {
                    amount_type: "fixed",
                    price_amount: 2900,
                    price_currency: "usd",
                    is_archived: false,
                  },
                ],
              }),
            );
          } else if (req.url === "/v1/checkouts/") {
            res.end(
              JSON.stringify({
                id: randomUUID(),
                url: "https://checkout.polar.sh/local-fixture-only",
              }),
            );
          } else if (req.url?.startsWith("/v1/checkouts/")) {
            res.end(
              JSON.stringify({
                url: "https://checkout.polar.sh/local-fixture-only",
              }),
            );
          } else if (req.url === "/v1/customer-sessions/") {
            res.end(
              JSON.stringify({
                customer_portal_url:
                  "https://polar.sh/portal/local-fixture-only",
              }),
            );
          } else {
            res.statusCode = 404;
            res.end("{}");
          }
        });
      });
      await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve),
      );
      const address = server.address();
      if (!address || typeof address === "string") throw Error();
      fixtureOrigin = "http://127.0.0.1:" + address.port;
      const adapter = new PolarAdapter((input, init) => {
        const url = new URL(String(input));
        expect(["sandbox-api.polar.sh", "api.polar.sh"]).toContain(
          url.hostname,
        );
        return fetch(fixtureOrigin + url.pathname, init);
      });
      const mod = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async (userId: string) => ({
            userId,
            email: (userId === invited ? "invited" : userId) + "@example.test",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
            issuedAt: Math.floor(Date.now() / 1000),
          }),
        })
        .overrideProvider(AiProviderAdapter)
        .useValue(new FixtureAiProviderAdapter())
        .overrideProvider(PolarAdapter)
        .useValue(adapter)
        .compile();
      app = configureApp(mod.createNestApplication());
      await app.init();
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({ name: "Billing fixtures", slug: "billing-" + randomUUID() });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      workspace = made.body.id;
      for (const id of [analyst, other, invited])
        await request(app.getHttpServer())
          .get("/api/v1/account")
          .set("Authorization", auth(id))
          .expect(200);
      await admin.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'analyst',now())",
        [randomUUID(), workspace, analyst],
      );
    }, 30000);
    afterAll(async () => {
      await app?.close();
      await admin?.end();
      if (server)
        await new Promise<void>((resolve) => server.close(() => resolve()));
      for (const [key, value] of Object.entries({
        BILLING_PROVIDER: saved.provider,
        RATE_LIMIT_ENABLED: saved.enabled,
        POLAR_ACCESS_TOKEN: saved.token,
        POLAR_PRODUCT_IDS: saved.products,
        POLAR_WEBHOOK_SECRET: saved.secret,
      })) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
    it("requires ownership, prepares idempotently and grants only after signed settlement", async () => {
      const current = await get();
      expect(current.status, JSON.stringify(current.body)).toBe(200);
      expect(current.body).toMatchObject({ planId: "free", mode: "local" });
      expect(current.body.plans).toHaveLength(5);
      await request(app.getHttpServer())
        .get(base() + "/billing")
        .set("Authorization", auth(analyst))
        .expect(403);
      await request(app.getHttpServer())
        .get(base() + "/billing")
        .set("Authorization", auth(other))
        .expect(404);
      const key = randomUUID(),
        payload = { planId: "business", interval: "monthly" };
      const open = () =>
        request(app.getHttpServer())
          .post(base() + "/billing/checkout")
          .set("Authorization", auth())
          .set("If-Match", current.body.revision)
          .set("Idempotency-Key", key)
          .send(payload);
      const [a, b] = await Promise.all([open(), open()]);
      expect(a.status, JSON.stringify(a.body)).toBe(200);
      expect(b.status).toBe(200);
      expect(a.body.localSessionId).toBe(b.body.localSessionId);
      expect((await get()).body.planId).toBe("free");
      await request(app.getHttpServer())
        .post(base() + "/billing/checkout")
        .set("Authorization", auth())
        .set("If-Match", current.body.revision)
        .set("Idempotency-Key", key)
        .send({ ...payload, planId: "creator" })
        .expect(409);
      const complete = () =>
        request(app.getHttpServer())
          .post(
            base() + "/billing/sessions/" + a.body.localSessionId + "/complete",
          )
          .set("Authorization", auth())
          .send({ outcome: "success" });
      const settled = await complete();
      expect(settled.status, JSON.stringify(settled.body)).toBe(200);
      expect(settled.body.billing.planId).toBe("business");
      await complete().expect(200);
      const invoices = (await get()).body.invoices;
      expect(invoices).toHaveLength(1);
      const downloaded = await request(app.getHttpServer())
        .get(base() + "/billing/invoices/" + invoices[0].id)
        .set("Authorization", auth());
      expect(downloaded.status).toBe(200);
      expect(downloaded.text).toContain("No real payment was collected");
    }, 20000);
    it("verifies exact raw bytes, rejects replay conflicts and fetches latest state for old events", async () => {
      const state = (
        await admin.query(
          "SELECT reference,snapshot FROM local_billing_states WHERE workspace_id=$1",
          [workspace],
        )
      ).rows[0];
      const event = {
          id: randomUUID(),
          type: "subscription.updated",
          reference: state.reference,
          created: Math.floor(Date.now() / 1000),
        },
        raw = Buffer.from(JSON.stringify(event));
      const send = (body: Buffer, signature = signBilling(body)) =>
        request(app.getHttpServer())
          .post("/api/v1/webhooks/billing/local")
          .set("Content-Type", "application/json")
          .set("Billing-Signature", signature)
          .send(body.toString());
      await send(Buffer.from(raw.toString() + " "), signBilling(raw)).expect(
        400,
      );
      await send(
        raw,
        signBilling(raw, Math.floor(Date.now() / 1000) - 301),
      ).expect(400);
      const next = {
        ...state.snapshot,
        planId: "creator",
        version: state.snapshot.version + 1,
      };
      await admin.query(
        "UPDATE local_billing_states SET snapshot=$1 WHERE workspace_id=$2",
        [JSON.stringify(next), workspace],
      );
      const accepted = await send(raw);
      expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
      expect((await get()).body.planId).toBe("creator");
      expect((await send(raw)).body.replayed).toBe(true);
      await send(
        Buffer.from(JSON.stringify({ ...event, type: "invoice.failed" })),
      ).expect(409);
      const late = await send(
        Buffer.from(JSON.stringify({ ...event, id: randomUUID() })),
      );
      expect(late.body.stale).toBe(true);
      expect((await get()).body.planId).toBe("creator");
    }, 15000);
    it("handles payment failure, recovery, cancellation, resume and scheduled downgrades without deleting drafts", async () => {
      await action("checkout", "business");
      const tool = await newTool("Preserved through billing changes");
      expect(tool.status).toBe(201);
      const failed = await action("payment-method", undefined, "failure");
      expect(failed.body.billing.status).toBe("past_due");
      expect(failed.body.billing.planId).toBe("business");
      expect((await action("payment-recovery")).body.billing.status).toBe(
        "active",
      );
      expect((await action("cancel")).body.billing.status).toBe("canceling");
      expect((await action("resume")).body.billing.status).toBe("active");
      const downgraded = await action("downgrade", "free");
      expect(downgraded.body.billing).toMatchObject({
        planId: "business",
        pendingPlanId: "free",
      });
      const ended = await action("payment-method", undefined, "advance-period");
      expect(ended.body.billing.planId).toBe("free");
      await request(app.getHttpServer())
        .get(base() + "/widgets/" + tool.body.id)
        .set("Authorization", auth())
        .expect(200);
    }, 25000);
    it("enforces atomic tool, publishing, lead, AI and seat quotas through real write paths", async () => {
      const old = (
        await admin.query(
          "SELECT limits FROM billing_plans WHERE id='white_label'",
        )
      ).rows[0].limits;
      try {
        await admin.query(
          "UPDATE billing_plans SET limits=$1 WHERE id='white_label'",
          [
            JSON.stringify({
              widgets: 2,
              published: 1,
              aiCredits: 2,
              leads: 2,
              seats: 3,
              brandingRemoval: true,
            }),
          ],
        );
        await action("checkout", "white_label");
        const tool = await newTool("Quota tool");
        expect(tool.status, JSON.stringify(tool.body)).toBe(201);
        const denied = await request(app.getHttpServer())
          .post(base() + "/widgets/" + tool.body.id + "/duplicate")
          .set("Authorization", auth())
          .send({});
        expect(denied.status, JSON.stringify(denied.body)).toBe(402);
        expect(denied.body.error.code).toBe("PLAN_LIMIT_REACHED");
        const version = tool.body.versions[0];
        await admin.query(
          "UPDATE widget_versions SET status='approved' WHERE id=$1",
          [version.id],
        );
        const published = await request(app.getHttpServer())
          .post(base() + "/widgets/" + tool.body.id + "/publish")
          .set("Authorization", auth())
          .set("If-Match", '"' + tool.body.revision + '"')
          .send({ versionId: version.id });
        expect(published.status, JSON.stringify(published.body)).toBe(200);
        const otherTool = (
          await request(app.getHttpServer())
            .get(base() + "/widgets")
            .set("Authorization", auth())
        ).body.items.find((row: { id: string }) => row.id !== tool.body.id);
        const detail = (
          await request(app.getHttpServer())
            .get(base() + "/widgets/" + otherTool.id)
            .set("Authorization", auth())
        ).body;
        await admin.query(
          "UPDATE widget_versions SET status='approved' WHERE id=$1",
          [detail.versions[0].id],
        );
        await request(app.getHttpServer())
          .post(base() + "/widgets/" + otherTool.id + "/publish")
          .set("Authorization", auth())
          .set("If-Match", '"' + detail.revision + '"')
          .send({ versionId: detail.versions[0].id })
          .expect(402);
        const body = {
          name: "Quota customer",
          contact: "customer@example.test",
          inputs: { quantity: 10 },
          versionChecksum: version.checksum,
          termsAccepted: true,
          consentVersion: "2026-12-v1",
        };
        const post = (key: string) =>
          request(app.getHttpServer())
            .post("/api/v1/public/widgets/" + tool.body.slug + "/submissions")
            .set("Idempotency-Key", key)
            .send(body);
        const first = randomUUID();
        expect((await post(first)).status).toBe(201);
        expect((await post(first)).body.idempotentReplay).toBe(true);
        expect((await post(randomUUID())).status).toBe(201);
        expect((await post(randomUUID())).status).toBe(402);
        const ai = () =>
          request(app.getHttpServer())
            .post(base() + "/ai/generate-draft")
            .set("Authorization", auth())
            .send({
              prompt: "Build a simple printing quote calculator",
              currency: "USD",
              answers: {},
            });
        expect((await ai()).status).toBe(200);
        expect((await ai()).status).toBe(200);
        expect((await ai()).status).toBe(429);
        const invite = await request(app.getHttpServer())
          .post(base() + "/invitations")
          .set("Authorization", auth())
          .send({ email: "invited@example.test", role: "editor" });
        expect(invite.status, JSON.stringify(invite.body)).toBe(201);
        await request(app.getHttpServer())
          .post(base() + "/invitations")
          .set("Authorization", auth())
          .send({ email: "extra@example.test", role: "editor" })
          .expect(402);
        await request(app.getHttpServer())
          .post("/api/v1/invitations/accept")
          .set("Authorization", auth(invited))
          .send({
            token: new URL(invite.body.inviteUrl).searchParams.get("token"),
          })
          .expect(200);
        const usage = (await get()).body.usage;
        expect(
          usage.find((row: { label: string }) => row.label === "Inquiries")
            .used,
        ).toBe(2);
      } finally {
        await admin.query(
          "UPDATE billing_plans SET limits=$1 WHERE id='white_label'",
          [JSON.stringify(old)],
        );
      }
    }, 30000);

    it("keeps failed initial and repeated payments unpaid until an explicit recovery", async () => {
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({
          name: "Unpaid billing fixture",
          slug: "unpaid-" + randomUUID(),
        });
      expect(made.status).toBe(201);
      const root = "/api/v1/workspaces/" + made.body.id;
      async function perform(kind: string, outcome: string) {
        const current = await request(app.getHttpServer())
          .get(root + "/billing")
          .set("Authorization", auth());
        const opened = await request(app.getHttpServer())
          .post(root + "/billing")
          .set("Authorization", auth())
          .set("If-Match", current.body.revision)
          .set("Idempotency-Key", randomUUID())
          .send({
            action: kind,
            ...(kind === "checkout" ? { planId: "business" } : {}),
            interval: "monthly",
          });
        expect(opened.status).toBe(200);
        const settled = await request(app.getHttpServer())
          .post(
            root +
              "/billing/sessions/" +
              opened.body.localSessionId +
              "/complete",
          )
          .set("Authorization", auth())
          .send({ outcome });
        expect(settled.status, JSON.stringify(settled.body)).toBe(200);
        return settled.body.billing;
      }
      const failed = await perform("checkout", "failure");
      expect(failed.planId).toBe("free");
      expect(failed.graceEndsAt).toBeUndefined();
      expect((await perform("payment-method", "failure")).planId).toBe("free");
      expect((await perform("payment-recovery", "success")).planId).toBe(
        "business",
      );
    }, 20000);
    it("rate limits billing actions with Retry-After and preserves unpaid access", async () => {
      const current = await get();
      process.env.RATE_LIMIT_ENABLED = "true";
      try {
        let last;
        for (let n = 0; n < 11; n++)
          last = await request(app.getHttpServer())
            .post(base() + "/billing/portal")
            .set("Authorization", auth())
            .set("If-Match", current.body.revision)
            .set("Idempotency-Key", randomUUID())
            .send({ action: "payment-method" });
        expect(last?.status).toBe(429);
        expect(Number(last?.headers["retry-after"])).toBeGreaterThan(0);
      } finally {
        process.env.RATE_LIMIT_ENABLED = "false";
      }
    }, 20000);
    it("processes Polar Standard Webhooks and hosted HTTP contracts against an isolated transport fixture", async () => {
      process.env.BILLING_PROVIDER = "polar";
      process.env.POLAR_ACCESS_TOKEN = "local-polar-fixture-only";
      process.env.POLAR_WEBHOOK_SECRET =
        "whsec_" +
        Buffer.from("local-polar-signing-fixture-key-only").toString("base64");
      const product = randomUUID();
      process.env.POLAR_PRODUCT_IDS = JSON.stringify({
        business_monthly: product,
      });
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({
          name: "Polar transport fixture",
          slug: "polar-" + randomUUID(),
        });
      expect(made.status).toBe(201);
      const root = "/api/v1/workspaces/" + made.body.id;
      const current = await request(app.getHttpServer())
        .get(root + "/billing")
        .set("Authorization", auth());
      expect(current.status).toBe(200);
      const checkout = await request(app.getHttpServer())
        .post(root + "/billing/checkout")
        .set("Authorization", auth())
        .set("If-Match", current.body.revision)
        .set("Idempotency-Key", randomUUID())
        .send({ planId: "business", interval: "monthly" });
      expect(checkout.status, JSON.stringify(checkout.body)).toBe(200);
      expect(checkout.body.url).toMatch(/^https:\/\/checkout.polar.sh/);
      const duplicateCheckout = await request(app.getHttpServer())
        .post(root + "/billing/checkout")
        .set("Authorization", auth())
        .set("If-Match", current.body.revision)
        .set("Idempotency-Key", randomUUID())
        .send({ planId: "business", interval: "monthly" });
      expect(duplicateCheckout.status).toBe(409);
      const reference = randomUUID(),
        customer = randomUUID(),
        now = new Date();
      providerState = {
        id: reference,
        customer_id: customer,
        product_id: product,
        status: "active",
        current_period_start: now.toISOString(),
        current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
        created_at: now.toISOString(),
        modified_at: now.toISOString(),
        cancel_at_period_end: false,
        customer: { external_id: made.body.id },
        pending_update: null,
      };
      const event = { type: "subscription.updated", data: { id: reference } },
        body = JSON.stringify(event),
        id = "event_" + randomUUID(),
        timestamp = String(Math.floor(Date.now() / 1000));
      const key = Buffer.from(
        (process.env.POLAR_WEBHOOK_SECRET ?? "").slice(6),
        "base64",
      );
      const signature =
        "v1," +
        createHmac("sha256", key)
          .update(id + "." + timestamp + "." + body)
          .digest("base64");
      const send = (raw = body, sig = signature) =>
        request(app.getHttpServer())
          .post("/api/v1/webhooks/billing/polar")
          .set("Content-Type", "application/json")
          .set("webhook-id", id)
          .set("webhook-timestamp", timestamp)
          .set("webhook-signature", sig)
          .send(raw);
      await send(body + " ").expect(403);
      const applied = await send();
      expect(applied.status, JSON.stringify(applied.body)).toBe(200);
      expect((await send()).body.replayed).toBe(true);
      const updated = await request(app.getHttpServer())
        .get(root + "/billing")
        .set("Authorization", auth());
      expect(updated.body.planId).toBe("business");
      const portal = await request(app.getHttpServer())
        .post(root + "/billing/portal")
        .set("Authorization", auth())
        .set("If-Match", updated.body.revision)
        .set("Idempotency-Key", randomUUID())
        .send({ action: "payment-method" });
      expect(portal.status, JSON.stringify(portal.body)).toBe(200);
      expect(portal.body.url).toMatch(/^https:\/\/polar.sh/);
      expect(
        providerCalls.some(
          (call) =>
            call.path === "/v1/checkouts/" &&
            call.body.external_customer_id === made.body.id,
        ),
      ).toBe(true);
      process.env.BILLING_PROVIDER = "local";
    }, 25000);
  },
);
