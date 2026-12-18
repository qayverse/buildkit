import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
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
      await app.init();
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
