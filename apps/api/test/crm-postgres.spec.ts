import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  databaseIdentity,
  emptyIdentity,
} from "../src/prisma/database-context";
import { AppModule } from "../src/app.module";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { configureApp } from "../src/main";
import { startNotificationWorker } from "../src/crm/notification.worker";
import { unsubscribeToken } from "../src/crm/notification-token";
import { csvCell } from "../src/crm/contracts";

describe.skipIf(process.env.FOUNDATION_DB_TESTS !== "true")(
  "BE-11 real CRM, analytics and notification delivery",
  () => {
    const owner = randomUUID(),
      other = randomUUID(),
      analyst = randomUUID();
    let app: INestApplication,
      admin: Client,
      workspace: string,
      widget: string,
      slug: string,
      checksum: string,
      lead: string;
    let delivery:
      Awaited<ReturnType<typeof startNotificationWorker>> | undefined;
    const auth = (id = owner) => "Bearer " + id;
    const path = () => "/api/v1/workspaces/" + workspace;
    async function waitFor<T>(
      load: () => Promise<T>,
      ready: (value: T) => boolean,
    ) {
      const end = Date.now() + 12000;
      let result = await load();
      while (!ready(result) && Date.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        result = await load();
      }
      return result;
    }
    beforeAll(async () => {
      const url = new URL(process.env.DIRECT_URL ?? "");
      if (url.hostname !== "127.0.0.1" || url.pathname !== "/buildkit_local")
        throw Error("Isolated local database required");
      admin = new Client({ connectionString: process.env.DIRECT_URL });
      await admin.connect();
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async (userId: string) => ({
            userId,
            email: "owner@example.test",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
            issuedAt: Math.floor(Date.now() / 1000),
          }),
        })
        .compile();
      app = configureApp(module.createNestApplication());
      await app.init();
      const created = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", auth())
        .send({ name: "CRM fixture", slug: "crm-" + randomUUID() });
      expect(created.status).toBe(201);
      workspace = created.body.id;
      for (const user of [other, analyst])
        await admin.query("INSERT INTO users(id,updated_at) VALUES($1,now())", [
          user,
        ]);
      await admin.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'analyst',now())",
        [randomUUID(), workspace, analyst],
      );
      const tool = await request(app.getHttpServer())
        .post(path() + "/widgets")
        .set("Authorization", auth())
        .send({
          source: "template",
          templateId: "printing-quote",
          name: "CRM quote",
          slug: "crm-quote-" + randomUUID(),
        });
      expect(tool.status).toBe(201);
      widget = tool.body.id;
      slug = tool.body.slug;
      checksum = tool.body.versions[0].checksum;
      await admin.query(
        "UPDATE widget_versions SET status='published' WHERE id=$1",
        [tool.body.versions[0].id],
      );
      await admin.query(
        "UPDATE widgets SET status='published',published_version_id=$1 WHERE id=$2",
        [tool.body.versions[0].id, widget],
      );
    }, 30000);
    afterAll(async () => {
      await delivery?.close();
      await app?.close();
      await admin?.end();
    });
    it("deduplicates consented public analytics and keeps sample calculations isolated", async () => {
      const sessionId = randomUUID(),
        event = {
          eventId: randomUUID(),
          sessionId,
          eventType: "view",
          versionChecksum: checksum,
          source: "qr",
          device: "mobile",
          consent: true,
        };
      const publicWidget = await databaseIdentity.run(
        { ...emptyIdentity(), publicSlug: slug },
        () =>
          app
            .get(PrismaService)
            .widget.findFirst({ where: { slug, status: "published" } }),
      );
      expect(publicWidget?.id).toBe(widget);
      const first = await request(app.getHttpServer())
        .post("/api/v1/public/widgets/" + slug + "/events")
        .send(event);
      expect(first.status).toBe(200);
      expect(first.body.recorded).toBe(true);
      const duplicate = await request(app.getHttpServer())
        .post("/api/v1/public/widgets/" + slug + "/events")
        .send({ ...event, eventId: randomUUID() });
      expect(duplicate.body.duplicate).toBe(true);
      expect(
        (
          await request(app.getHttpServer())
            .post("/api/v1/public/widgets/" + slug + "/events")
            .send({ ...event, eventId: randomUUID(), consent: false })
        ).status,
      ).toBe(400);
      await request(app.getHttpServer())
        .post("/api/v1/public/widgets/" + slug + "/events")
        .send({ ...event, eventId: randomUUID(), eventType: "start" })
        .expect(200);
      const before = await admin.query(
        "SELECT count(*)::int AS count FROM analytics_events WHERE workspace_id=$1",
        [workspace],
      );
      await request(app.getHttpServer())
        .post(path() + "/widgets/" + widget + "/simulate")
        .set("Authorization", auth())
        .send({ inputs: { quantity: 100 } })
        .expect(200);
      const after = await admin.query(
        "SELECT count(*)::int AS count FROM analytics_events WHERE workspace_id=$1",
        [workspace],
      );
      expect(after.rows).toEqual(before.rows);
    });
    it("captures an authoritative public lead, retries the queue and delivers once to the local mailbox", async () => {
      await request(app.getHttpServer())
        .put(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .send({ enabled: true })
        .expect(200);
      process.env.NOTIFICATION_DELIVERY_MODE = "disabled-for-failure-test";
      delivery = await startNotificationWorker();
      const key = "crm-" + randomUUID();
      const payload = {
        name: "=SUM(1,2)",
        contact: "+923001234567",
        inputs: { quantity: 100 },
        versionChecksum: checksum,
        termsAccepted: true,
        notes: "Please call",
      };
      const submitted = await request(app.getHttpServer())
        .post("/api/v1/public/widgets/" + slug + "/submissions")
        .set("Idempotency-Key", key)
        .send(payload);
      expect(submitted.status).toBe(201);
      expect(submitted.body.total).toBe(30);
      lead = submitted.body.submissionId;
      const replay = await request(app.getHttpServer())
        .post("/api/v1/public/widgets/" + slug + "/submissions")
        .set("Idempotency-Key", key)
        .send(payload);
      expect(replay.body.submissionId).toBe(lead);
      expect(replay.body.idempotentReplay).toBe(true);
      const load = async () => {
        const result = await admin.query<{
          id: string;
          status: string;
          attempts: number;
        }>(
          "SELECT id,status,attempts FROM notification_outbox WHERE lead_id=$1",
          [lead],
        );
        return result.rows[0];
      };
      const failed = await waitFor(load, (row) => row?.status === "retry");
      expect(failed?.status).toBe("retry");
      process.env.NOTIFICATION_DELIVERY_MODE = "capture";
      await admin.query(
        "UPDATE notification_outbox SET next_attempt_at=now() WHERE lead_id=$1",
        [lead],
      );
      await delivery.poll();
      const sent = await waitFor(load, (row) => row?.status === "delivered");
      expect(sent?.status).toBe("delivered");
      expect(sent?.attempts).toBe(2);
      if (!sent) throw Error("No notification delivery was created");
      const file = resolve(
        process.env.NOTIFICATION_CAPTURE_ROOT ??
          "../../tmp/notification-mailbox",
        sent.id + ".eml",
      );
      expect(existsSync(file)).toBe(true);
      const email = readFileSync(file, "utf8");
      expect(email).toContain("New BuildKit quote");
      expect(email).not.toContain("=SUM(1,2)");
      expect(
        (
          await admin.query(
            "SELECT count(*)::int AS count FROM notification_outbox WHERE lead_id=$1",
            [lead],
          )
        ).rows[0].count,
      ).toBe(1);
    }, 20000);
    it("enforces role isolation, conflict checks, notes, follow-up and safe CSV export", async () => {
      await request(app.getHttpServer())
        .get(path() + "/leads")
        .set("Authorization", auth(other))
        .expect(404);
      await request(app.getHttpServer())
        .get(path() + "/leads")
        .set("Authorization", auth(analyst))
        .expect(403);
      const list = await request(app.getHttpServer())
        .get(path() + "/leads")
        .set("Authorization", auth())
        .expect(200);
      expect(list.body.items).toHaveLength(1);
      const detail = await request(app.getHttpServer())
        .get(path() + "/leads/" + lead)
        .set("Authorization", auth())
        .expect(200);
      expect(detail.body.whatsappUrl).toMatch(/^https:\/\/wa.me\/923001234567/);
      expect(detail.body.customerNote).toBe("Please call");
      expect(detail.body.versionNumber).toBe(1);
      expect(detail.body.answerLabels.quantity).toBe("Quantity (copies)");
      expect(detail.body.quoteTotal).toBe(30);
      await request(app.getHttpServer())
        .patch(path() + "/leads/" + lead)
        .set("Authorization", auth())
        .send({ status: "qualified" })
        .expect(428);
      await request(app.getHttpServer())
        .patch(path() + "/leads/" + lead)
        .set("Authorization", auth())
        .set("If-Match", '"99"')
        .send({ status: "qualified" })
        .expect(409);
      const changed = await request(app.getHttpServer())
        .patch(path() + "/leads/" + lead)
        .set("Authorization", auth())
        .set("If-Match", detail.headers.etag ?? "")
        .send({
          status: "qualified",
          followUpAt: new Date(Date.now() + 86400000).toISOString(),
        })
        .expect(200);
      expect(changed.body.revision).toBe(2);
      await request(app.getHttpServer())
        .post(path() + "/leads/" + lead + "/notes")
        .set("Authorization", auth())
        .send({ body: "Confirmed requirements" })
        .expect(201);
      const exported = await request(app.getHttpServer())
        .get(path() + "/leads/export")
        .set("Authorization", auth())
        .expect(200);
      expect(exported.text).toContain(`"'=SUM(1,2)"`);
      expect(csvCell("\t=1+1")).toBe(`"'\t=1+1"`);
      const analytics = await request(app.getHttpServer())
        .get(path() + "/analytics?days=7")
        .set("Authorization", auth(analyst))
        .expect(200);
      expect(analytics.body.totals).toMatchObject({
        view: 1,
        start: 1,
        submit: 1,
      });
      expect(analytics.body.daily.length).toBeGreaterThan(0);
      const overview = await request(app.getHttpServer())
        .get(path() + "/overview")
        .set("Authorization", auth(analyst))
        .expect(200);
      expect(overview.body.metrics.leads.current).toBe(1);
      const search = await request(app.getHttpServer())
        .get(path() + "/search?q=SUM")
        .set("Authorization", auth(analyst))
        .expect(200);
      expect(search.body.leads).toEqual([]);
    }, 20000);
    it("honors signed unsubscribe, restricts the worker role and erases personal data atomically", async () => {
      const preference = await admin.query(
        "SELECT id,token_version FROM notification_preferences WHERE workspace_id=$1 AND user_id=$2",
        [workspace, owner],
      );
      const value = preference.rows[0];
      const token = unsubscribeToken(value.id, value.token_version);
      await request(app.getHttpServer())
        .post(
          "/api/v1/public/notifications/unsubscribe?token=" +
            encodeURIComponent(token + "x"),
        )
        .send({})
        .expect(400);
      await request(app.getHttpServer())
        .post(
          "/api/v1/public/notifications/unsubscribe?token=" +
            encodeURIComponent(token),
        )
        .send({})
        .expect(200);
      const preferences = await request(app.getHttpServer())
        .get(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .expect(200);
      expect(preferences.body.enabled).toBe(false);
      await request(app.getHttpServer())
        .post(
          "/api/v1/public/notifications/unsubscribe?token=" +
            encodeURIComponent(token),
        )
        .send({})
        .expect(200);
      await request(app.getHttpServer())
        .put(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .send({ enabled: true })
        .expect(200);
      await request(app.getHttpServer())
        .post(
          "/api/v1/public/notifications/unsubscribe?token=" +
            encodeURIComponent(token),
        )
        .send({})
        .expect(400);
      const currentPreference = await request(app.getHttpServer())
        .get(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .expect(200);
      expect(currentPreference.body.enabled).toBe(true);
      await request(app.getHttpServer())
        .put(path() + "/notifications/preferences")
        .set("Authorization", auth())
        .send({ enabled: false })
        .expect(200);
      const workerDb = new Client({
        connectionString: process.env.WORKER_DATABASE_URL,
      });
      await workerDb.connect();
      try {
        await expect(workerDb.query("SELECT * FROM leads")).rejects.toThrow();
      } finally {
        await workerDb.end();
      }
      expect(
        (
          await admin.query(
            "SELECT relforcerowsecurity FROM pg_class WHERE oid='leads'::regclass",
          )
        ).rows[0].relforcerowsecurity,
      ).toBe(true);
      await request(app.getHttpServer())
        .delete(path() + "/leads/" + lead + "/personal-data")
        .set("Authorization", auth())
        .set("If-Match", '"1"')
        .expect(409);
      await request(app.getHttpServer())
        .delete(path() + "/leads/" + lead + "/personal-data")
        .set("Authorization", auth())
        .set("If-Match", '"2"')
        .expect(200);
      const detail = await request(app.getHttpServer())
        .get(path() + "/leads/" + lead)
        .set("Authorization", auth())
        .expect(200);
      expect(detail.body.contact).toBe("");
      expect(detail.body.notes).toEqual([]);
      expect(detail.body.quoteTotal).toBe(30);
      expect(detail.body.anonymizedAt).toBeTruthy();
    });
  },
);
