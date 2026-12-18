import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { AiProviderAdapter } from "../src/authoring/ai-provider.adapter";
import { UniversalWidgetConfigSchema } from "../src/widgets/universal-widget.schema";
import { configureApp } from "../src/main";

describe.skipIf(process.env.FOUNDATION_DB_TESTS !== "true")(
  "real local PostgreSQL tenant foundation",
  () => {
    const userA = randomUUID(),
      userB = randomUUID(),
      workspaceA = randomUUID(),
      workspaceB = randomUUID();
    const profileA = randomUUID(),
      profileB = randomUUID();
    let admin: Client, app: INestApplication;
    beforeAll(async () => {
      if (!process.env.DIRECT_URL || !process.env.DATABASE_URL)
        throw Error("Local PostgreSQL URLs are required");
      const url = new URL(process.env.DIRECT_URL);
      if (
        !["localhost", "127.0.0.1"].includes(url.hostname) ||
        url.pathname !== "/buildkit_local"
      )
        throw Error(
          "Database tests require the isolated local buildkit_local database",
        );
      admin = new Client({ connectionString: process.env.DIRECT_URL });
      await admin.connect();
      await admin.query(
        "INSERT INTO users(id,updated_at) VALUES($1,now()),($2,now())",
        [userA, userB],
      );
      await admin.query(
        "INSERT INTO workspaces(id,name,slug,updated_at) VALUES($1,$2,$3,now()),($4,$5,$6,now())",
        [
          workspaceA,
          "Tenant A",
          "a-" + workspaceA,
          workspaceB,
          "Tenant B",
          "b-" + workspaceB,
        ],
      );
      await admin.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'owner',now()),($4,$5,$6,'owner',now())",
        [randomUUID(), workspaceA, userA, randomUUID(), workspaceB, userB],
      );
      await admin.query(
        "INSERT INTO business_profiles(id,workspace_id,legal_name,updated_at) VALUES($1,$2,'Tenant A',now()),($3,$4,'Tenant B',now())",
        [profileA, workspaceA, profileB, workspaceB],
      );
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async (token: string) => ({
            userId: token,
            email: "local@example.test",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
          }),
        })
        .compile();
      app = configureApp(module.createNestApplication());
      process.env.DOCUMENT_WORKER_ENABLED = "true";
      try {
        await app.init();
      } finally {
        process.env.DOCUMENT_WORKER_ENABLED = "false";
      }
    }, 30000);
    afterAll(async () => {
      await app?.close();
      await admin?.end();
    });
    it("enforces membership and pooled context across two real tenants", async () => {
      const own = await request(app.getHttpServer())
        .get("/api/v1/workspaces/" + workspaceA + "/profile")
        .set("Authorization", "Bearer " + userA);
      expect(own.status).toBe(200);
      const denied = await request(app.getHttpServer())
        .get("/api/v1/workspaces/" + workspaceB + "/profile")
        .set("Authorization", "Bearer " + userA);
      expect(denied.status).toBe(404);
      const requests = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          request(app.getHttpServer())
            .get(
              "/api/v1/workspaces/" +
                (i % 2 ? workspaceA : workspaceB) +
                "/profile",
            )
            .set("Authorization", "Bearer " + (i % 2 ? userA : userB)),
        ),
      );
      expect(requests.every((response) => response.status === 200)).toBe(true);
      const runtime = new Client({
        connectionString: process.env.DATABASE_URL,
      });
      await runtime.connect();
      try {
        expect(
          (await runtime.query("SELECT id FROM business_profiles")).rows,
        ).toEqual([]);
        await runtime.query("BEGIN");
        await runtime.query(
          "SELECT set_config('app.user_id',$1,true),set_config('app.workspace_id',$2,true)",
          [userA, workspaceA],
        );
        expect(
          (await runtime.query("SELECT id FROM business_profiles")).rows,
        ).toEqual([{ id: profileA }]);
        await expect(
          runtime.query(
            "UPDATE business_profiles SET legal_name='foreign' WHERE id=$1 RETURNING id",
            [profileB],
          ),
        ).resolves.toMatchObject({ rowCount: 0 });
        await runtime.query("ROLLBACK");
        expect(
          (await runtime.query("SELECT id FROM business_profiles")).rows,
        ).toEqual([]);
      } finally {
        await runtime.end();
      }
    });
    it("rejects disabled users and revoked membership with live rows", async () => {
      await admin.query("UPDATE users SET disabled_at=now() WHERE id=$1", [
        userA,
      ]);
      expect(
        (
          await request(app.getHttpServer())
            .get("/api/v1/auth/session")
            .set("Authorization", "Bearer " + userA)
        ).status,
      ).toBe(401);
      await admin.query("UPDATE users SET disabled_at=NULL WHERE id=$1", [
        userA,
      ]);
      await admin.query(
        "UPDATE memberships SET status='disabled' WHERE workspace_id=$1",
        [workspaceA],
      );
      expect(
        (
          await request(app.getHttpServer())
            .get("/api/v1/workspaces/" + workspaceA + "/profile")
            .set("Authorization", "Bearer " + userA)
        ).status,
      ).toBe(404);
    });
    it("creates a workspace atomically under the restricted application role", async () => {
      const result = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .set("Authorization", "Bearer " + userB)
        .send({ name: "New workspace", slug: "new-" + randomUUID() });
      expect(result.status).toBe(201);
      expect(result.body.name).toBe("New workspace");
    });
    it("paginates connected tools within the tenant", async () => {
      const ids = [randomUUID(), randomUUID()];
      for (const [index, id] of ids.entries())
        await admin.query(
          "INSERT INTO widgets(id,workspace_id,created_by_user_id,name,slug,template_id,template_version,updated_at) VALUES($1,$2,$3,$4,$5,'printing-quote','1.0.0',now())",
          [id, workspaceB, userB, "Page fixture " + index, "page-" + id],
        );
      const path = "/api/v1/workspaces/" + workspaceB + "/widgets";
      const first = await request(app.getHttpServer())
        .get(path)
        .query({ q: "Page fixture", limit: 1, sort: "name_asc" })
        .set("Authorization", "Bearer " + userB);
      expect(first.status).toBe(200);
      expect(first.body.items[0].id).toBe(ids[0]);
      const second = await request(app.getHttpServer())
        .get(path)
        .query({
          q: "Page fixture",
          limit: 1,
          sort: "name_asc",
          cursor: first.body.nextCursor,
        })
        .set("Authorization", "Bearer " + userB);
      expect(second.status).toBe(200);
      expect(second.body.items[0].id).toBe(ids[1]);
      expect(second.body.nextCursor).toBeNull();
    });
    it("serializes concurrent checkpoints using the real widget row lock", async () => {
      const path = "/api/v1/workspaces/" + workspaceB + "/widgets";
      const created = await request(app.getHttpServer())
        .post(path)
        .set("Authorization", "Bearer " + userB)
        .send({
          source: "template",
          templateId: "printing-quote",
          name: "Concurrent",
          slug: "concurrent-" + randomUUID(),
        });
      expect(created.status).toBe(201);
      const results = await Promise.all(
        [0, 1].map(() =>
          request(app.getHttpServer())
            .post(path + "/" + created.body.id + "/checkpoints")
            .set("Authorization", "Bearer " + userB)
            .send({}),
        ),
      );
      expect(results.map((r) => r.status)).toEqual([201, 201]);
      expect(results.map((r) => r.body.versionNumber).sort()).toEqual([2, 3]);
    });
    it("uploads and asynchronously extracts real private CSV bytes through Redis", async () => {
      const root = "/api/v1/workspaces/" + workspaceB + "/rate-cards";
      const bytes = Buffer.from('item,unit,rate\n"Printed, sheet",copy,2.50');
      const requested = await request(app.getHttpServer())
        .post(root + "/upload-url")
        .set("Authorization", "Bearer " + userB)
        .send({
          filename: "actual.csv",
          mimeType: "text/csv",
          sizeBytes: bytes.length,
        });
      expect(requested.status).toBe(201);
      expect(requested.body.uploadUrl).not.toContain("storage.buildkit.local");
      const path = root + "/jobs/" + requested.body.jobId;
      expect(
        (
          await request(app.getHttpServer())
            .put(path + "/content")
            .set("Authorization", "Bearer " + userA)
            .set("Content-Type", "application/octet-stream")
            .send(bytes)
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app.getHttpServer())
            .put(path + "/content")
            .set("Authorization", "Bearer " + userB)
            .set("Content-Type", "application/octet-stream")
            .send(bytes)
        ).status,
      ).toBe(200);
      expect(
        (
          await request(app.getHttpServer())
            .post(path + "/process")
            .set("Authorization", "Bearer " + userB)
            .send({})
        ).status,
      ).toBe(200);
      let result;
      const until = Date.now() + 15000;
      do {
        result = await request(app.getHttpServer())
          .get(path)
          .set("Authorization", "Bearer " + userB);
        if (
          result.body.status === "extracted" ||
          result.body.status === "failed"
        )
          break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      } while (Date.now() < until);
      expect(result?.body.status).toBe("extracted");
      expect(result?.body.extractedVersion.extractedRates[0].rate).toBe(2.5);
      const repeated = await request(app.getHttpServer())
        .post(path + "/process")
        .set("Authorization", "Bearer " + userB)
        .send({});
      expect(repeated.body.extractedVersion.id).toBe(
        result?.body.extractedVersion.id,
      );
    }, 20000);
    it("reserves the final AI credit atomically and releases failed provider attempts", async () => {
      const root = "/api/v1/workspaces";
      const created = await request(app.getHttpServer())
        .post(root)
        .set("Authorization", "Bearer " + userB)
        .send({ name: "Quota test", slug: "quota-" + randomUUID() });
      expect(created.status).toBe(201);
      const id = created.body.id;
      const previous = process.env.AI_API_KEY;
      delete process.env.AI_API_KEY;
      try {
        const failed = await request(app.getHttpServer())
          .post(root + "/" + id + "/ai/generate-draft")
          .set("Authorization", "Bearer " + userB)
          .send({
            prompt: "Use my confirmed pricing",
            currency: "USD",
            answers: {},
          });
        expect(failed.status).toBe(503);
      } finally {
        if (previous !== undefined) process.env.AI_API_KEY = previous;
      }
      const failures = await admin.query(
        "SELECT status,credits_used FROM ai_usage_events WHERE workspace_id=$1",
        [id],
      );
      expect(failures.rows).toEqual([{ status: "failed", credits_used: 0 }]);
      await admin.query(
        "INSERT INTO ai_usage_events(id,workspace_id,user_id,action,credits_used,model,status) VALUES($1,$2,$3,'generate_draft',9,'test-fixture','succeeded')",
        [randomUUID(), id, userB],
      );
      const fixture = vi
        .spyOn(app.get(AiProviderAdapter), "generateDraft")
        .mockImplementation(async () => {
          await new Promise((resolve) => setTimeout(resolve, 100));
          return {
            model: "test-fixture",
            clarificationQuestions: [],
            recommendedTitle: "Reviewed draft",
            recommendedSlug: "reviewed-draft",
            draftConfig: UniversalWidgetConfigSchema.parse({}),
          };
        });
      try {
        const results = await Promise.all(
          [0, 1].map(() =>
            request(app.getHttpServer())
              .post(root + "/" + id + "/ai/generate-draft")
              .set("Authorization", "Bearer " + userB)
              .send({
                prompt: "Use my confirmed pricing",
                currency: "USD",
                answers: {},
              }),
          ),
        );
        expect(results.map((result) => result.status).sort()).toEqual([
          200, 429,
        ]);
        expect(fixture).toHaveBeenCalledTimes(1);
      } finally {
        fixture.mockRestore();
      }
    });
    it("keeps favorites personal even between members of the same workspace", async () => {
      await admin.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'analyst',now())",
        [randomUUID(), workspaceB, userA],
      );
      const path = "/api/v1/workspaces/" + workspaceB + "/templates";
      const own = await request(app.getHttpServer())
        .post(path + "/printing-quote/favorite")
        .set("Authorization", "Bearer " + userA)
        .send({});
      expect(own.status).toBe(200);
      const other = await request(app.getHttpServer())
        .get(path + "/favorites")
        .set("Authorization", "Bearer " + userB);
      expect(other.status).toBe(200);
      expect(other.body.items).toHaveLength(0);
      const runtime = new Client({
        connectionString: process.env.DATABASE_URL,
      });
      await runtime.connect();
      try {
        await runtime.query("BEGIN");
        await runtime.query(
          "SELECT set_config('app.user_id',$1,true),set_config('app.workspace_id',$2,true)",
          [userB, workspaceB],
        );
        expect(
          (
            await runtime.query(
              "SELECT id FROM template_favorites WHERE workspace_id=$1",
              [workspaceB],
            )
          ).rows,
        ).toHaveLength(0);
        await runtime.query("ROLLBACK");
      } finally {
        await runtime.end();
      }
    });
    it("rejects suspended workspaces against current database state", async () => {
      await admin.query(
        "UPDATE workspaces SET status='suspended' WHERE id=$1",
        [workspaceB],
      );
      expect(
        (
          await request(app.getHttpServer())
            .get("/api/v1/workspaces/" + workspaceB + "/profile")
            .set("Authorization", "Bearer " + userB)
        ).status,
      ).toBe(404);
      await admin.query("UPDATE workspaces SET status='active' WHERE id=$1", [
        workspaceB,
      ]);
    });
  },
);
