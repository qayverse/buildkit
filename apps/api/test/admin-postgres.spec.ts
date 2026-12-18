import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/main";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  databaseIdentity,
  emptyIdentity,
} from "../src/prisma/database-context";
import { aiMetering } from "../src/authoring/ai-metering";

describe.skipIf(process.env.FOUNDATION_DB_TESTS !== "true")(
  "BE-14 scoped platform administration",
  () => {
    const operator = randomUUID(),
      owner = randomUUID(),
      outsider = randomUUID(),
      grant = randomUUID();
    let db: Client, app: INestApplication, workspace: string, foreign: string;
    const previous = process.env.RATE_LIMIT_ENABLED;
    const auth = (id: string = operator, aal = "aal2") =>
      "Bearer " + id + ":" + aal;
    const view = (id = operator, aal = "aal2") =>
      request(app.getHttpServer())
        .get("/api/v1/admin")
        .set("Authorization", auth(id, aal));
    function action(
      collection: string,
      record: { id: string; revision: string },
      kind: string,
      key: string = randomUUID(),
    ) {
      return request(app.getHttpServer())
        .post("/api/v1/admin")
        .set("Authorization", auth())
        .set("If-Match", record.revision)
        .set("Idempotency-Key", key)
        .send({
          collection,
          id: record.id,
          action: kind,
          reason: "Confirmed local support request",
          scope: grant,
        });
    }
    beforeAll(async () => {
      const url = new URL(process.env.DIRECT_URL ?? "");
      if (url.hostname !== "127.0.0.1" || url.pathname !== "/buildkit_local")
        throw Error("Local DB required");
      process.env.RATE_LIMIT_ENABLED = "false";
      db = new Client({ connectionString: url.href });
      await db.connect();
      const mod = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(SupabaseJwtVerifier)
        .useValue({
          verifyAccessToken: async (token: string) => {
            const [userId, aal] = token.split(":");
            return {
              userId,
              email: userId + "@example.test",
              assuranceLevel: aal,
              issuedAt: Math.floor(Date.now() / 1000),
              expiresAt: new Date(Date.now() + 60000).toISOString(),
            };
          },
        })
        .compile();
      app = configureApp(mod.createNestApplication());
      await app.init();
      for (const id of [operator, owner, outsider])
        await request(app.getHttpServer())
          .get("/api/v1/account")
          .set("Authorization", auth(id))
          .expect(200);
      const create = async (id: string) => {
        const result = await request(app.getHttpServer())
          .post("/api/v1/workspaces")
          .set("Authorization", auth(id))
          .send({
            name: "Scoped admin " + id.slice(0, 4),
            slug: "admin-" + randomUUID(),
          });
        expect(result.status, JSON.stringify(result.body)).toBe(201);
        return String(result.body.id);
      };
      workspace = await create(owner);
      foreign = await create(outsider);
      await db.query(
        "INSERT INTO buildkit_private.platform_admins(user_id,role) VALUES($1,'operator')",
        [operator],
      );
      await db.query(
        "INSERT INTO buildkit_private.support_grants(id,user_id,workspace_ids,reason,expires_at) VALUES($1,$2,$3,'Verified local support request',now()+interval '1 hour')",
        [grant, operator, [workspace]],
      );
    }, 30000);
    afterAll(async () => {
      await db?.query(
        "UPDATE system_template_publications SET enabled=true WHERE id='printing-quote'",
      );
      await db?.query("UPDATE users SET disabled_at=NULL WHERE id=$1", [owner]);
      await app?.close();
      await db?.end();
      if (previous === undefined) delete process.env.RATE_LIMIT_ENABLED;
      else process.env.RATE_LIMIT_ENABLED = previous;
    });
    it("requires separate role, verified MFA and explicit scope; normal tenant routes stay isolated", async () => {
      await request(app.getHttpServer()).get("/api/v1/admin").expect(401);
      await view(owner).expect(403);
      await view(operator, "aal1").expect(403);
      const result = await view();
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      expect(result.body.scope).toBe(grant);
      expect(result.body.workspaces.map((r: { id: string }) => r.id)).toEqual([
        workspace,
      ]);
      expect(result.body.users.map((r: { id: string }) => r.id)).not.toContain(
        outsider,
      );
      const denied = await db.query(
        "SELECT count(*)::int n FROM buildkit_private.admin_audit WHERE actor_id=$1 AND action='access.denied'",
        [operator],
      );
      expect(denied.rows[0].n).toBeGreaterThan(0);
      const normal = await databaseIdentity.run(
        { ...emptyIdentity(), userId: operator },
        () => app.get(PrismaService).workspace.findMany(),
      );
      expect(normal).toHaveLength(0);
      await expect(
        app.get(PrismaService)
          .$executeRaw`UPDATE buildkit_private.platform_admins SET role='operator' WHERE user_id=${owner}::uuid`,
      ).rejects.toThrow();
    });
    it("suspends/restores only scoped workspaces with idempotency and stale revision protection", async () => {
      const initial = await view(),
        record = initial.body.workspaces[0],
        key = randomUUID();
      const [one, two] = await Promise.all([
        action("workspaces", record, "suspend", key),
        action("workspaces", record, "suspend", key),
      ]);
      expect(one.status, JSON.stringify(one.body)).toBe(200);
      expect(two.status, JSON.stringify(two.body)).toBe(200);
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspace}/overview`)
        .set("Authorization", auth(owner))
        .expect(404);
      await action("workspaces", record, "restore").expect(409);
      await action("workspaces", record, "restore", key).expect(409);
      const current = await view();
      await action("workspaces", current.body.workspaces[0], "restore").expect(
        200,
      );
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspace}/overview`)
        .set("Authorization", auth(owner))
        .expect(200);
      await action(
        "workspaces",
        { id: foreign, revision: "fake" },
        "suspend",
      ).expect(403);
      const audit = await db.query(
        "SELECT count(*)::int n FROM buildkit_private.admin_audit WHERE actor_id=$1 AND action='suspend' AND target=$2",
        [operator, workspace],
      );
      expect(audit.rows[0].n).toBe(1);
    });
    it("suspends users safely and refuses shared-outside-scope or own platform accounts", async () => {
      const snapshot = await view(),
        record = snapshot.body.users.find(
          (r: { id: string }) => r.id === owner,
        );
      const result = await action("users", record, "suspend");
      expect(result.status, JSON.stringify(result.body)).toBe(200);
      await request(app.getHttpServer())
        .get("/api/v1/account")
        .set("Authorization", auth(owner))
        .expect(401);
      const refreshed = await view();
      await action(
        "users",
        refreshed.body.users.find((r: { id: string }) => r.id === owner),
        "restore",
      ).expect(200);
      await db.query(
        "INSERT INTO memberships(id,workspace_id,user_id,role,updated_at) VALUES($1,$2,$3,'analyst',now())",
        [randomUUID(), foreign, owner],
      );
      const next = await view();
      await action(
        "users",
        next.body.users.find((r: { id: string }) => r.id === owner),
        "suspend",
      ).expect(403);
      await action(
        "users",
        { id: operator, revision: "fake" },
        "suspend",
      ).expect(403);
    });
    it("retires templates for new creation while preserving tools; support cannot manage templates", async () => {
      const make = () =>
        request(app.getHttpServer())
          .post(`/api/v1/workspaces/${workspace}/widgets`)
          .set("Authorization", auth(owner))
          .send({
            source: "template",
            templateId: "printing-quote",
            name: "Preserved template",
            slug: "preserved-" + randomUUID(),
          });
      const made = await make();
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const snapshot = await view(),
        record = snapshot.body.templates.find(
          (r: { id: string }) => r.id === "printing-quote",
        );
      await action("templates", record, "retire-template").expect(200);
      const list = await request(app.getHttpServer())
        .get("/api/v1/templates")
        .set("Authorization", auth(owner));
      expect(
        list.body.items.some((r: { id: string }) => r.id === "printing-quote"),
      ).toBe(false);
      await make().expect(400);
      await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspace}/widgets/${made.body.id}`)
        .set("Authorization", auth(owner))
        .expect(200);
      const next = await view(),
        retired = next.body.templates.find(
          (r: { id: string }) => r.id === "printing-quote",
        );
      await db.query(
        "UPDATE buildkit_private.platform_admins SET role='support' WHERE user_id=$1",
        [operator],
      );
      await action("templates", retired, "activate-template").expect(403);
      await db.query(
        "UPDATE buildkit_private.platform_admins SET role='operator' WHERE user_id=$1",
        [operator],
      );
      await action("templates", retired, "activate-template").expect(200);
    });
    it("rejects revoked/expired grants; bounds operational projections and preserves unknown metering", async () => {
      const result = await view();
      expect(result.status).toBe(200);
      expect(
        result.body.services.some((r: { id: string }) => r.id === "redis"),
      ).toBe(true);
      expect(result.body.audit.length).toBeLessThanOrEqual(100);
      expect(result.body.deliveryFailures.length).toBeLessThanOrEqual(20);
      await db.query(
        "UPDATE buildkit_private.support_grants SET revoked_at=now() WHERE id=$1",
        [grant],
      );
      await view().expect(403);
      await db.query(
        "UPDATE buildkit_private.support_grants SET revoked_at=NULL,created_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' WHERE id=$1",
        [grant],
      );
      await view().expect(403);
      expect(aiMetering({})).toEqual({
        inputTokens: null,
        outputTokens: null,
        estimatedCostMicros: null,
      });
    });
  },
);
