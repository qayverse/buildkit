import { randomUUID, createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { PrivateUploadStore } from "../src/authoring/private-upload.store";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/main";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { startNotificationWorker } from "../src/crm/notification.worker";
import { unsubscribeToken } from "../src/crm/notification-token";
import { resolveWebhook, webhookUrl } from "../src/business/webhook-transport";

describe.skipIf(process.env.FOUNDATION_DB_TESTS !== "true")(
  "BE-12 real business settings, teams and delivery",
  () => {
    const owner = randomUUID(),
      recipient = randomUUID(),
      other = randomUUID();
    const emails = new Map<string, string>([
      [owner, "owner-" + owner + "@example.test"],
      [recipient, "invited-" + recipient + "@example.test"],
      [other, "other-" + other + "@example.test"],
    ]);
    let app: INestApplication,
      admin: Client,
      workspace: string,
      widget: string,
      otherWorkspace: string;
    let worker: Awaited<ReturnType<typeof startNotificationWorker>> | undefined;
    let receiver: Server, endpoint: string;
    let received: { body: string; signature: string; timestamp: string }[] = [];
    let receiverStatus = 200;
    const auth = (id = owner) => "Bearer " + id;
    const path = () => "/api/v1/workspaces/" + workspace;
    const mail = (id: string) =>
      resolve(
        process.env.NOTIFICATION_CAPTURE_ROOT ??
          "../../tmp/notification-mailbox",
        id + ".eml",
      );
    async function waitFor<T>(
      fn: () => Promise<T>,
      ready: (value: T) => boolean,
    ) {
      let value = await fn();
      const end = Date.now() + 15000;
      while (!ready(value) && Date.now() < end) {
        await new Promise((r) => setTimeout(r, 100));
        value = await fn();
      }
      return value;
    }
    beforeAll(async () => {
      const url = new URL(process.env.DIRECT_URL ?? "");
      if (url.hostname !== "127.0.0.1" || url.pathname !== "/buildkit_local")
        throw Error("Isolated local database required");
      process.env.ALLOW_LOCAL_WEBHOOKS = "true";
      process.env.NOTIFICATION_DELIVERY_MODE = "capture";
      admin = new Client({ connectionString: process.env.DIRECT_URL });
      await admin.connect();
      const mod = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async (userId: string) => ({
            userId,
            email: emails.get(userId),
            expiresAt: new Date(Date.now() + 60000).toISOString(),
            issuedAt: Math.floor(Date.now() / 1000),
          }),
        })
        .compile();
      app = configureApp(mod.createNestApplication());
      await app.init();
      for (const id of [owner, other]) {
        const created = await request(app.getHttpServer())
          .post("/api/v1/workspaces")
          .set("Authorization", auth(id))
          .send({
            name: "Business fixture " + id,
            slug: "business-" + randomUUID(),
          });
        expect(created.status, JSON.stringify(created.body)).toBe(201);
        if (id === owner) workspace = created.body.id;
        else otherWorkspace = created.body.id;
      }
      await request(app.getHttpServer())
        .get("/api/v1/account")
        .set("Authorization", auth(recipient))
        .expect(200);
      const tool = await request(app.getHttpServer())
        .post(path() + "/widgets")
        .set("Authorization", auth())
        .send({
          source: "template",
          templateId: "printing-quote",
          name: "Business facts tool",
          slug: "facts-" + randomUUID(),
        });
      expect(tool.status).toBe(201);
      widget = tool.body.id;
      receiver = createServer((req, res) => {
        const parts: Buffer[] = [];
        req.on("data", (part) => parts.push(Buffer.from(part)));
        req.on("end", () => {
          received.push({
            body: Buffer.concat(parts).toString(),
            signature: String(req.headers["x-buildkit-signature"]),
            timestamp: String(req.headers["x-buildkit-timestamp"]),
          });
          res.writeHead(receiverStatus);
          res.end("received");
        });
      });
      await new Promise<void>((r) => receiver.listen(0, "127.0.0.1", r));
      const address = receiver.address();
      if (!address || typeof address === "string") throw Error();
      endpoint = "http://127.0.0.1:" + address.port + "/events";
    }, 30000);
    afterAll(async () => {
      await worker?.close();
      await app?.close();
      await admin?.end();
      if (receiver) await new Promise<void>((r) => receiver.close(() => r()));
      delete process.env.ALLOW_LOCAL_WEBHOOKS;
    });
    it("versions confirmed facts, preserves overrides and changes drafts only", async () => {
      const before = (
        await request(app.getHttpServer())
          .get(path() + "/profile")
          .set("Authorization", auth())
      ).body;
      const saved = await request(app.getHttpServer())
        .patch(path() + "/profile")
        .set("Authorization", auth())
        .set("If-Match", '"' + before.revision + '"')
        .send({
          ...before,
          id: undefined,
          revision: undefined,
          updatedAt: undefined,
          profile: {
            facts: [{ key: "unitRate", value: 3.25, confirmed: true }],
          },
        });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(saved.body.profile.facts[0]).toMatchObject({
        source: "manual",
        version: 1,
      });
      const original = (
        await admin.query(
          "SELECT config FROM widget_versions WHERE widget_id=$1 ORDER BY version_number LIMIT 1",
          [widget],
        )
      ).rows[0].config;
      let bound = await request(app.getHttpServer())
        .put(path() + "/widgets/" + widget + "/profile-bindings")
        .set("Authorization", auth())
        .set("If-Match", '"1"')
        .send({ bindings: { "pricing.unitRate": "unitRate" }, overrides: {} });
      expect(bound.status, JSON.stringify(bound.body)).toBe(200);
      expect(bound.body.config.pricing.unitRate).toBe(3.25);
      const changed = await request(app.getHttpServer())
        .patch(path() + "/profile")
        .set("Authorization", auth())
        .set("If-Match", '"' + saved.body.revision + '"')
        .send({
          legalName: saved.body.legalName,
          timezone: "UTC",
          profile: {
            facts: [{ key: "unitRate", value: 4.5, confirmed: true }],
          },
        });
      expect(changed.status).toBe(200);
      const impact = await request(app.getHttpServer())
        .get(path() + "/profile/impacts")
        .set("Authorization", auth());
      expect(impact.status).toBe(200);
      expect(impact.body.items[0].changes[0]).toMatchObject({
        before: 3.25,
        after: 4.5,
      });
      await request(app.getHttpServer())
        .post(path() + "/profile/impacts/" + widget + "/apply")
        .set("Authorization", auth())
        .set("If-Match", '"' + bound.body.revision + '"')
        .send({ profileRevision: saved.body.revision })
        .expect(409);
      const applied = await request(app.getHttpServer())
        .post(path() + "/profile/impacts/" + widget + "/apply")
        .set("Authorization", auth())
        .set("If-Match", '"' + bound.body.revision + '"')
        .send({ profileRevision: changed.body.revision });
      expect(applied.status, JSON.stringify(applied.body)).toBe(200);
      expect(
        (
          await admin.query(
            "SELECT config FROM widget_versions WHERE widget_id=$1 ORDER BY version_number LIMIT 1",
            [widget],
          )
        ).rows[0].config,
      ).toEqual(original);
      bound = await request(app.getHttpServer())
        .put(path() + "/widgets/" + widget + "/profile-bindings")
        .set("Authorization", auth())
        .set("If-Match", '"' + applied.body.revision + '"')
        .send({
          bindings: { "pricing.unitRate": "unitRate" },
          overrides: { "pricing.unitRate": 8 },
        });
      expect(bound.body.config.pricing.unitRate).toBe(8);
      const history = await request(app.getHttpServer())
        .get(path() + "/profile/history")
        .set("Authorization", auth());
      expect(history.body.items.length).toBeGreaterThanOrEqual(3);
      await request(app.getHttpServer())
        .get(path() + "/profile/history")
        .set("Authorization", auth(other))
        .expect(404);
    }, 20000);
    it("captures hashed invitations, rejects wrong recipients, accepts idempotently and protects ownership", async () => {
      const invite = await request(app.getHttpServer())
        .post(path() + "/invitations")
        .set("Authorization", auth())
        .send({ email: emails.get(recipient), role: "editor" });
      expect(invite.status, JSON.stringify(invite.body)).toBe(201);
      const token = new URL(invite.body.inviteUrl).searchParams.get("token");
      const stored = (
        await admin.query(
          "SELECT token_hash,token_encrypted FROM team_invitations WHERE id=$1",
          [invite.body.id],
        )
      ).rows[0];
      expect(stored.token_hash).not.toBe(token);
      expect(stored.token_encrypted).not.toContain(token);
      worker = await startNotificationWorker();
      await worker.poll();
      expect(
        (
          await waitFor(
            () =>
              admin.query(
                "SELECT delivery_status FROM team_invitations WHERE id=$1",
                [invite.body.id],
              ),
            (r) => r.rows[0]?.delivery_status === "delivered",
          )
        ).rows[0]?.delivery_status,
      ).toBe("delivered");
      expect(readFileSync(mail(invite.body.id), "utf8")).toContain(
        "/join?token=" + token,
      );
      await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", auth(other))
        .send({ token })
        .expect(403);
      const accept = await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", auth(recipient))
        .send({ token });
      expect(accept.status, JSON.stringify(accept.body)).toBe(200);
      await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", auth(recipient))
        .send({ token })
        .expect(200);
      await request(app.getHttpServer())
        .get(path() + "/members")
        .set("Authorization", auth(recipient))
        .expect(403);
      const team = (
        await request(app.getHttpServer())
          .get(path() + "/members")
          .set("Authorization", auth())
      ).body;
      const mine = team.members.find(
        (m: { userId: string }) => m.userId === owner,
      );
      await request(app.getHttpServer())
        .delete(path() + "/members/" + mine.id)
        .set("Authorization", auth())
        .set("If-Match", '"' + mine.revision + '"')
        .send({})
        .expect(409);
      const second = await request(app.getHttpServer())
        .post(path() + "/invitations")
        .set("Authorization", auth())
        .send({
          email: "revoke-" + randomUUID() + "@example.test",
          role: "analyst",
        });
      expect(second.status).toBe(201);
      await request(app.getHttpServer())
        .delete(path() + "/invitations/" + second.body.id)
        .set("Authorization", auth())
        .set("If-Match", '"1"')
        .send({})
        .expect(200);
      await request(app.getHttpServer())
        .get(
          "/api/v1/invitations/preview?token=" +
            new URL(second.body.inviteUrl).searchParams.get("token"),
        )
        .expect(404);
    }, 25000);
    it("sends signed webhooks, records failures and retries without redirects", async () => {
      await expect(
        resolveWebhook("https://127.0.0.1/private"),
      ).resolves.toBeDefined();
      const hook = await request(app.getHttpServer())
        .post(path() + "/webhooks")
        .set("Authorization", auth())
        .send({ url: endpoint, events: ["profile.updated"], enabled: true });
      expect(hook.status, JSON.stringify(hook.body)).toBe(201);
      receiverStatus = 503;
      received = [];
      const queued = await request(app.getHttpServer())
        .post(path() + "/webhooks/" + hook.body.id + "/test")
        .set("Authorization", auth())
        .send({});
      expect(queued.status).toBe(200);
      await worker?.poll();
      const failed = await waitFor(
        () =>
          admin.query("SELECT status FROM webhook_deliveries WHERE id=$1", [
            queued.body.id,
          ]),
        (r) => r.rows[0]?.status === "retry",
      );
      expect(failed.rows[0]?.status).toBe("retry");
      expect(received[0]?.signature).toBe(
        "v1=" +
          createHmac("sha256", hook.body.secret)
            .update(received[0]?.timestamp + "." + received[0]?.body)
            .digest("hex"),
      );
      expect(received[0]?.body).not.toContain("token_encrypted");
      receiverStatus = 200;
      await admin.query(
        "UPDATE webhook_deliveries SET next_attempt_at=now() WHERE id=$1",
        [queued.body.id],
      );
      await worker?.poll();
      const sent = await waitFor(
        () =>
          admin.query(
            "SELECT status,attempts FROM webhook_deliveries WHERE id=$1",
            [queued.body.id],
          ),
        (r) => r.rows[0]?.status === "delivered",
      );
      expect(sent.rows[0]).toMatchObject({ status: "delivered", attempts: 2 });
      const listed = await request(app.getHttpServer())
        .get(path() + "/webhooks")
        .set("Authorization", auth());
      expect(JSON.stringify(listed.body)).not.toContain(hook.body.secret);
      delete process.env.ALLOW_LOCAL_WEBHOOKS;
      expect(() => webhookUrl(endpoint)).toThrow();
      await expect(resolveWebhook("https://10.0.0.1/hook")).rejects.toThrow();
      process.env.ALLOW_LOCAL_WEBHOOKS = "true";
    }, 25000);
    it("delivers one weekly digest and honors channel-specific opt-out", async () => {
      const pref = await request(app.getHttpServer())
        .put(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .send({ enabled: true, weeklyDigest: true });
      expect(pref.status, JSON.stringify(pref.body)).toBe(200);
      expect(pref.body.weeklyDigest).toBe(true);
      const due = (
        await admin.query(
          "UPDATE notification_preferences SET next_digest_at=now()-interval '1 minute' WHERE workspace_id=$1 AND user_id=$2 RETURNING id,token_version",
          [workspace, owner],
        )
      ).rows[0];
      await worker?.poll();
      const out = await waitFor(
        () =>
          admin.query(
            "SELECT id,status FROM notification_outbox WHERE preference_id=$1 AND kind='weekly_digest'",
            [due.id],
          ),
        (r) => r.rows[0]?.status === "delivered",
      );
      expect(out.rows[0]?.status).toBe("delivered");
      expect(readFileSync(mail(out.rows[0].id), "utf8")).toContain(
        "Calculations:",
      );
      await worker?.poll();
      expect(
        (
          await admin.query(
            "SELECT count(*)::int AS n FROM notification_outbox WHERE preference_id=$1 AND kind='weekly_digest'",
            [due.id],
          )
        ).rows[0].n,
      ).toBe(1);
      await request(app.getHttpServer())
        .post(
          "/api/v1/public/notifications/unsubscribe?token=" +
            unsubscribeToken(due.id, due.token_version, "weekly_digest"),
        )
        .send({})
        .expect(200);
      const after = await request(app.getHttpServer())
        .get(path() + "/notifications/preferences")
        .set("Authorization", auth());
      expect(after.body).toMatchObject({ enabled: true, weeklyDigest: false });
    }, 25000);
    it("exports only this workspace without secrets and physically cleans a confirmed disposable workspace", async () => {
      const exported = await request(app.getHttpServer())
        .get(path() + "/data/export")
        .set("Authorization", auth());
      expect(exported.status).toBe(200);
      expect(exported.text).toContain('"type":"complete"');
      expect(exported.text).not.toContain(otherWorkspace);
      expect(exported.text).not.toContain('"token_hash":');
      expect(exported.text).not.toContain('"secret_encrypted":');
      await request(app.getHttpServer())
        .get(path() + "/data/export")
        .set("Authorization", auth(recipient))
        .expect(403);
      const challenge = await request(app.getHttpServer())
        .post("/api/v1/workspaces/" + otherWorkspace + "/data/deletion")
        .set("Authorization", auth(other))
        .send({});
      expect(challenge.status).toBe(201);
      await request(app.getHttpServer())
        .post("/api/v1/account/deletions/" + challenge.body.id + "/confirm")
        .set("Authorization", auth())
        .send({ token: challenge.body.token, confirmation: "wrong" })
        .expect(404);
      await request(app.getHttpServer())
        .post("/api/v1/account/deletions/" + challenge.body.id + "/confirm")
        .set("Authorization", auth(other))
        .send({ token: challenge.body.token, confirmation: "wrong" })
        .expect(409);
      const confirmed = await request(app.getHttpServer())
        .post("/api/v1/account/deletions/" + challenge.body.id + "/confirm")
        .set("Authorization", auth(other))
        .send({
          token: challenge.body.token,
          confirmation: "Business fixture " + other,
        });
      expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
      await worker?.poll();
      const erased = await waitFor(
        () =>
          admin.query("SELECT status FROM data_deletion_requests WHERE id=$1", [
            challenge.body.id,
          ]),
        (r) => r.rows[0]?.status === "completed",
      );
      expect(erased.rows[0]?.status).toBe("completed");
      expect(
        (
          await admin.query("SELECT id FROM workspaces WHERE id=$1", [
            otherWorkspace,
          ])
        ).rowCount,
      ).toBe(0);
      const account = await request(app.getHttpServer())
        .post("/api/v1/account/deletions")
        .set("Authorization", auth(other))
        .send({});
      expect(account.status).toBe(201);
      await request(app.getHttpServer())
        .post("/api/v1/account/deletions/" + account.body.id + "/confirm")
        .set("Authorization", auth(other))
        .send({ token: account.body.token, confirmation: "DELETE" })
        .expect(200);
      await worker?.poll();
      const deleted = await waitFor(
        () =>
          admin.query("SELECT status FROM data_deletion_requests WHERE id=$1", [
            account.body.id,
          ]),
        (r) => r.rows[0]?.status === "completed",
      );
      expect(deleted.rows[0]?.status).toBe("completed");
      await request(app.getHttpServer())
        .get("/api/v1/account")
        .set("Authorization", auth(other))
        .expect(401);
    }, 30000);

    it("serializes concurrent owner changes and rejects expired or replaced invitation tokens", async () => {
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({ name: "Ownership fixture", slug: "ownership-" + randomUUID() });
      expect(made.status).toBe(201);
      const id = made.body.id,
        root = "/api/v1/workspaces/" + id;
      const memberId = randomUUID();
      await admin.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'editor',now())",
        [memberId, id, recipient],
      );
      const promoted = await request(app.getHttpServer())
        .patch(root + "/members/" + memberId)
        .set("Authorization", auth())
        .set("If-Match", '"1"')
        .send({ role: "owner" });
      expect(promoted.status, JSON.stringify(promoted.body)).toBe(200);
      const mine = (
        await admin.query(
          "SELECT id,revision FROM memberships WHERE workspace_id=$1 AND user_id=$2",
          [id, owner],
        )
      ).rows[0];
      const outcomes = await Promise.all([
        request(app.getHttpServer())
          .patch(root + "/members/" + mine.id)
          .set("Authorization", auth())
          .set("If-Match", '"' + mine.revision + '"')
          .send({ role: "editor" }),
        request(app.getHttpServer())
          .patch(root + "/members/" + memberId)
          .set("Authorization", auth(recipient))
          .set("If-Match", '"2"')
          .send({ role: "editor" }),
      ]);
      expect(outcomes.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        (
          await admin.query(
            "SELECT count(*)::int AS n FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=$1 AND m.role='owner' AND m.status='active' AND u.disabled_at IS NULL",
            [id],
          )
        ).rows[0].n,
      ).toBe(1);
      const expired = await request(app.getHttpServer())
        .post(path() + "/invitations")
        .set("Authorization", auth())
        .send({
          email: "expiry-" + randomUUID() + "@example.test",
          role: "analyst",
        });
      expect(expired.status).toBe(201);
      const raw = new URL(expired.body.inviteUrl).searchParams.get("token");
      await admin.query(
        "UPDATE team_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",
        [expired.body.id],
      );
      await request(app.getHttpServer())
        .get("/api/v1/invitations/preview?token=" + raw)
        .expect(404);
      const renewed = await request(app.getHttpServer())
        .post(path() + "/invitations/" + expired.body.id + "/resend")
        .set("Authorization", auth())
        .set("If-Match", '"1"')
        .send({});
      expect(renewed.status).toBe(200);
      await request(app.getHttpServer())
        .get("/api/v1/invitations/preview?token=" + raw)
        .expect(404);
      await request(app.getHttpServer())
        .get(
          "/api/v1/invitations/preview?token=" +
            new URL(renewed.body.inviteUrl).searchParams.get("token"),
        )
        .expect(200);
    }, 20000);
    it("includes source-file bytes in export and purges populated fixture data and files", async () => {
      const made = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({
          name: "Disposable source files",
          slug: "source-" + randomUUID(),
        });
      expect(made.status).toBe(201);
      const id = made.body.id,
        root = "/api/v1/workspaces/" + id;
      const tool = await request(app.getHttpServer())
        .post(root + "/widgets")
        .set("Authorization", auth())
        .send({
          source: "template",
          templateId: "printing-quote",
          name: "Disposable tool",
          slug: "disposable-" + randomUUID(),
        });
      expect(tool.status).toBe(201);
      const job = randomUUID(),
        rate = randomUUID(),
        key = "workspaces/" + id + "/rate-cards/" + rate + "/" + job,
        bytes = Buffer.from("name,price\nLocal item,12.50\n");
      const store = new PrivateUploadStore();
      await store.put(key, bytes);
      await admin.query(
        "INSERT INTO document_upload_jobs(id,workspace_id,rate_card_id,created_by_user_id,filename,mime_type,size_bytes,storage_key,updated_at) VALUES($1,$2,$3,$4,'rates.csv','text/csv',$5,$6,now())",
        [job, id, rate, owner, bytes.length, key],
      );
      const exported = await request(app.getHttpServer())
        .get(root + "/data/export")
        .set("Authorization", auth());
      expect(exported.status).toBe(200);
      const file = exported.text
        .trim()
        .split("\n")
        .map((line: string) => JSON.parse(line))
        .find((row: { type: string }) => row.type === "file");
      expect(file.data).toBe(bytes.toString("base64"));
      const challenge = await request(app.getHttpServer())
        .post(root + "/data/deletion")
        .set("Authorization", auth())
        .send({});
      expect(challenge.status).toBe(201);
      await request(app.getHttpServer())
        .post("/api/v1/account/deletions/" + challenge.body.id + "/confirm")
        .set("Authorization", auth())
        .send({
          token: challenge.body.token,
          confirmation: "Disposable source files",
        })
        .expect(200);
      await worker?.poll();
      const result = await waitFor(
        () =>
          admin.query(
            "SELECT status,payload FROM data_deletion_requests WHERE id=$1",
            [challenge.body.id],
          ),
        (r) => r.rows[0]?.status === "completed",
      );
      expect(result.rows[0]).toMatchObject({
        status: "completed",
        payload: {},
      });
      expect(await store.exists(key)).toBe(false);
      expect(
        (
          await admin.query("SELECT id FROM widgets WHERE workspace_id=$1", [
            id,
          ])
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await admin.query(
            "SELECT id FROM document_upload_jobs WHERE workspace_id=$1",
            [id],
          )
        ).rowCount,
      ).toBe(0);
      const force = (
        await admin.query(
          "SELECT relforcerowsecurity FROM pg_class WHERE relname='leads'",
        )
      ).rows[0];
      expect(force.relforcerowsecurity).toBe(true);
    }, 20000);
  },
);
