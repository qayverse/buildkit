import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { configureApp } from "../src/main";
import { PrismaService } from "../src/prisma/prisma.service";
import { InMemoryPrismaService } from "./helpers/in-memory-prisma";

const ISSUER = "https://test-project.supabase.co/auth/v1";
const AUDIENCE = "authenticated";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const ANALYST_A = "33333333-3333-4333-8333-333333333333";

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

describe("BE-05 My Tools and template library APIs", () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let privateKey: SigningKey;
  let tokenA: string;
  let tokenB: string;
  let tokenAnalystA: string;
  let workspaceAId: string;

  async function signUserToken(userId: string, email: string): Promise<string> {
    return new SignJWT({ email })
      .setProtectedHeader({ alg: "ES256", kid: "test-key-1" })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(privateKey);
  }

  beforeAll(async () => {
    const pair = await generateKeyPair("ES256");
    privateKey = pair.privateKey;
    const publicJwk: JWK = await exportJWK(pair.publicKey);
    publicJwk.kid = "test-key-1";
    publicJwk.alg = "ES256";
    publicJwk.use = "sig";

    const verifier = new SupabaseJwtVerifier({
      config: {
        issuer: ISSUER,
        audience: AUDIENCE,
        jwksUri: `${ISSUER}/.well-known/jwks.json`,
      },
      getKey: createLocalJWKSet({ keys: [publicJwk] }),
    });

    prisma = new InMemoryPrismaService();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SupabaseJwtVerifier)
      .useValue(verifier)
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    tokenA = await signUserToken(OWNER_A, "owner-a@example.com");
    tokenB = await signUserToken(OWNER_B, "owner-b@example.com");
    tokenAnalystA = await signUserToken(ANALYST_A, "analyst-a@example.com");

    const wsRes = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Lahore Printing", slug: "lahore-printing" })
      .expect(201);

    workspaceAId = wsRes.body.id;

    await prisma.user.upsert({
      where: { id: ANALYST_A },
      create: { id: ANALYST_A },
      update: {},
    });
    await prisma.membership.create({
      data: {
        id: "99999999-9999-4999-8999-999999999991",
        workspaceId: workspaceAId,
        userId: ANALYST_A,
        role: "analyst",
        status: "active",
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("supports template details and workspace template favorites", async () => {
    const detail = await request(app.getHttpServer())
      .get("/api/v1/templates/solar-estimator")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(detail.body.id).toBe("solar-estimator");
    expect(detail.body.defaultConfig.fields.length).toBeGreaterThan(0);

    await request(app.getHttpServer())
      .get("/api/v1/templates/nonexistent")
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(404);

    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/templates/solar-estimator/favorite`,
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    const favs = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/templates/favorites`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(favs.body.items).toHaveLength(1);
    expect(favs.body.items[0].id).toBe("solar-estimator");

    await request(app.getHttpServer())
      .delete(
        `/api/v1/workspaces/${workspaceAId}/templates/solar-estimator/favorite`,
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    const favsAfter = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/templates/favorites`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(favsAfter.body.items).toHaveLength(0);
  });

  it("manages full widget lifecycle, versions, search, filters, role checks, and tenant isolation", async () => {
    // Analyst cannot create widgets -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set("Authorization", `Bearer ${tokenAnalystA}`)
      .send({
        source: "blank",
        name: "Blocked Tool",
        slug: "blocked-tool",
      })
      .expect(403);

    // Create from template
    const w1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        source: "template",
        templateId: "printing-quote",
        name: "Flyer Print Quote",
        slug: "flyer-print-quote",
      })
      .expect(201);

    expect(w1.headers.etag).toBe('"1"');
    expect(w1.body.versions).toHaveLength(1);
    expect(w1.body.versions[0].versionNumber).toBe(1);
    expect(w1.body.versions[0].checksum).toMatch(/^[a-f0-9]{64}$/);

    // Create from prompt draft
    const w2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        source: "prompt",
        name: "Solar Roof Quote",
        slug: "solar-roof-quote",
        config: { currency: "PKR" },
      })
      .expect(201);

    // Search + sort + pagination
    const page1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/widgets?sort=name_asc&limit=1`)
      .set("Authorization", `Bearer ${tokenAnalystA}`)
      .expect(200);

    expect(page1.body.items).toHaveLength(1);
    expect(page1.body.items[0].name).toBe("Flyer Print Quote");
    expect(page1.body.nextCursor).toBeTruthy();

    const searchSolar = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/widgets?q=solar`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(searchSolar.body.items).toHaveLength(1);
    expect(searchSolar.body.items[0].id).toBe(w2.body.id);

    // Duplicate
    const dup = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/duplicate`,
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Flyer Print Quote V2", slug: "flyer-print-v2" })
      .expect(201);
    expect(dup.body.slug).toBe("flyer-print-v2");
    expect(dup.body.versions).toHaveLength(1);

    // Rename with ETag CAS
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/rename`)
      .set("Authorization", `Bearer ${tokenA}`)
      .set("If-Match", '"99"')
      .send({ name: "Stale Rename" })
      .expect(409);

    const renamed = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/rename`)
      .set("Authorization", `Bearer ${tokenA}`)
      .set("If-Match", '"1"')
      .send({ name: "Brochure Print Quote" })
      .expect(200);
    expect(renamed.body.name).toBe("Brochure Print Quote");
    expect(renamed.headers.etag).toBe('"2"');

    for (const action of ["archive", "restore"]) {
      await request(app.getHttpServer())
        .post(
          `/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/${action}`,
        )
        .set("Authorization", `Bearer ${tokenA}`)
        .set("If-Match", '"1"')
        .expect(409);
    }
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .set("If-Match", '"1"')
      .expect(409);

    // Archive and restore
    const archived = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/archive`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(archived.body.status).toBe("archived");

    const restored = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${w1.body.id}/restore`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(restored.body.status).toBe("draft");

    // Soft delete and restore
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceAId}/widgets/${w2.body.id}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    const activeList = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(
      activeList.body.items.map((x: { id: string }) => x.id),
    ).not.toContain(w2.body.id);

    const restoredDeleted = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${w2.body.id}/restore`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);
    expect(restoredDeleted.body.deletedAt).toBeNull();

    // Cross-tenant denial
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(404);
  });
});
