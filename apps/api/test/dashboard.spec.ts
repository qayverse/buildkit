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

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

describe("BE-04 Dashboard summaries, activity, usage, and search", () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let privateKey: SigningKey;
  let tokenA: string;
  let tokenB: string;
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

    const wsRes = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Lahore Solar", slug: "lahore-solar-dash" })
      .expect(201);

    workspaceAId = wsRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("derives overview metrics, recent tools, getting started, activity, usage, and search from workspace state", async () => {
    // 1. Initial overview before any widgets
    const initialOverview = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/overview`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(initialOverview.body.counts.totalWidgets).toBe(0);
    expect(initialOverview.body.gettingStarted.completedCount).toBe(0);
    expect(initialOverview.body.metrics.views.current).toBe(0);
    expect(
      initialOverview.body.metrics.conversionRate.currentPercent,
    ).toBeNull();

    // 2. Complete onboarding to create a widget + update profile + log event
    const sessionRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/discovery-sessions`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ industryId: "solar", answers: { goal: "quote" } })
      .expect(201);

    const completeRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionRes.body.id}/complete`,
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .set("If-Match", '"1"')
      .send({
        templateId: "solar-estimator",
        widgetName: "Solar Quote Calculator",
        widgetSlug: "solar-quote-calc",
        countryCode: "PK",
        currency: "PKR",
      })
      .expect(200);

    const widgetId = completeRes.body.widget.id as string;

    // Seed views & leads across current and previous 30-day windows
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    for (let i = 0; i < 4; i++) {
      await prisma.analyticsEvent.create({
        data: {
          id: `00000000-0000-4000-8000-00000000001${i}`,
          workspaceId: workspaceAId,
          widgetId,
          eventType: "view",
          createdAt: new Date(now - 2 * dayMs),
        },
      });
    }
    for (let i = 0; i < 2; i++) {
      await prisma.analyticsEvent.create({
        data: {
          id: `00000000-0000-4000-8000-00000000002${i}`,
          workspaceId: workspaceAId,
          widgetId,
          eventType: "view",
          createdAt: new Date(now - 40 * dayMs),
        },
      });
    }

    await prisma.analyticsEvent.create({
      data: {
        id: crypto.randomUUID(),
        workspaceId: workspaceAId,
        widgetId,
        eventType: "submit",
        createdAt: new Date(now - dayMs),
      },
    });
    await prisma.lead.create({
      data: {
        id: "00000000-0000-4000-8000-000000000031",
        workspaceId: workspaceAId,
        widgetId,
        name: "Bilal Ahmed",
        contact: "+923001112233",
        status: "new",
        createdAt: new Date(now - 1 * dayMs),
      },
    });

    // Deleted tools retain archived rows but must not inflate the sidebar count.
    const source = await prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: workspaceAId },
    });
    if (!source) throw Error("Missing source tool");
    await prisma.widget.create({
      data: {
        ...source,
        id: crypto.randomUUID(),
        slug: "deleted-solar",
        status: "archived",
        deletedAt: new Date(),
      },
    });
    // 3. Updated overview
    const overviewRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/overview?days=30`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(overviewRes.body.counts.totalWidgets).toBe(1);
    expect(overviewRes.body.counts.draftWidgets).toBe(1);
    expect(overviewRes.body.metrics.views.current).toBe(4);
    expect(overviewRes.body.metrics.views.previous).toBe(2);
    expect(overviewRes.body.metrics.views.changePercent).toBe(100);
    expect(overviewRes.body.metrics.leads.current).toBe(1);
    expect(overviewRes.body.metrics.conversionRate.currentPercent).toBe(25);
    expect(overviewRes.body.recentTools).toHaveLength(1);
    expect(overviewRes.body.recentTools[0].views).toBe(4);
    expect(overviewRes.body.recentTools[0].leads).toBe(1);
    expect(overviewRes.body.gettingStarted.completedCount).toBe(3);

    // 4. Activity feed with pagination
    const act1 = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/activity?limit=1`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(act1.body.items).toHaveLength(1);
    expect(act1.body.items[0].action).toBe("onboarding.completed");
    expect(act1.body.nextCursor).toBeTruthy();

    const act2 = await request(app.getHttpServer())
      .get(
        `/api/v1/workspaces/${workspaceAId}/activity?limit=5&cursor=${encodeURIComponent(act1.body.nextCursor)}`,
      )
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(act2.body.items).toHaveLength(1);
    expect(act2.body.items[0].action).toBe("workspace.created");
    expect(act2.body.nextCursor).toBeNull();

    // 5. Usage summary
    const usageRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/usage`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(usageRes.body.planTier).toBe("free");
    // BE-13 distinguishes ten saved Free tools from its one published-tool slot.
    expect(usageRes.body.widgets).toEqual({ used: 1, limit: 10, remaining: 9 });
    expect(usageRes.body.submissions).toEqual({
      used: 1,
      limit: 100,
      remaining: 99,
    });

    // 6. Global workspace search across tools, templates, and leads
    const searchSolar = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/search?q=solar`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(searchSolar.body.tools).toHaveLength(1);
    expect(
      searchSolar.body.templates
        .map((template: { id: string }) => template.id)
        .sort(),
    ).toEqual([
      "panel-cleaning",
      "service-routing",
      "solar-estimator",
      "solar-installation",
      "solar-package-demo",
      "survey-ready",
    ]);

    const searchLead = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/search?q=bilal`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    expect(searchLead.body.leads).toHaveLength(1);
    expect(searchLead.body.leads[0].name).toBe("Bilal Ahmed");

    // Cross-tenant denial
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/overview`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(404);
  });
});
