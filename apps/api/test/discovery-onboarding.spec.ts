import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
  SignJWT,
} from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { SupabaseJwtVerifier } from '../src/auth/supabase-jwt.verifier';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryPrismaService } from './helpers/in-memory-prisma';

const ISSUER = 'https://test-project.supabase.co/auth/v1';
const AUDIENCE = 'authenticated';

const OWNER_A = '11111111-1111-4111-8111-111111111111';
const OWNER_B = '22222222-2222-4222-8222-222222222222';

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

describe('BE-03 Onboarding discovery, templates, and save/resume', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let privateKey: SigningKey;
  let tokenA: string;
  let tokenB: string;
  let workspaceAId: string;

  async function signUserToken(userId: string, email: string): Promise<string> {
    return new SignJWT({ email })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-key-1' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(privateKey);
  }

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256');
    privateKey = pair.privateKey;
    const publicJwk: JWK = await exportJWK(pair.publicKey);
    publicJwk.kid = 'test-key-1';
    publicJwk.alg = 'ES256';
    publicJwk.use = 'sig';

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

    tokenA = await signUserToken(OWNER_A, 'owner-a@example.com');
    tokenB = await signUserToken(OWNER_B, 'owner-b@example.com');

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Lahore Solar Co', slug: 'lahore-solar' })
      .expect(201);

    workspaceAId = wsRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists system templates and scores deterministic recommendations (FR-14)', async () => {
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/templates?industryId=solar')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(listRes.body.items.length).toBe(6);
    expect(listRes.body.items[1].id).toBe('solar-package-demo');
    expect(listRes.body.items[0].id).toBe('solar-estimator');

    const recRes = await request(app.getHttpServer())
      .post('/api/v1/templates/recommend')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        industryId: 'solar',
        goal: 'quote',
        pricingModel: 'per_unit',
        hasRateCard: true,
      })
      .expect(200);

    expect(recRes.body.items[0].templateId).toBe('solar-estimator');
    expect(recRes.body.items[0].score).toBe(100);
    expect(recRes.body.items[0].matched).toBe(true);
    expect(recRes.body.items[0].reasons.length).toBeGreaterThanOrEqual(3);
  });

  it('supports adaptive onboarding, save/resume with ETag, rate-card handoff, and atomic completion (FR-15, FR-18)', async () => {
    // Create discovery session
    const createRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/discovery-sessions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        industryId: 'solar',
        answers: { goal: 'quote' },
      })
      .expect(201);

    const sessionId = createRes.body.id as string;
    expect(createRes.headers.etag).toBe('"1"');
    expect(createRes.body.recommendedTemplateId).toBe('solar-estimator');

    const questionIds = createRes.body.graph.nextQuestions.map(
      (q: { id: string }) => q.id,
    );
    expect(questionIds).toContain('offersBatteries');
    expect(createRes.body.graph.skippedQuestionIds).toContain('hasSetupFee');
    expect(createRes.body.graph.skippedQuestionIds).toContain('includesVenue');

    // Cross-tenant denial (returns 404 to prevent workspace enumeration)
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);

    // Missing If-Match -> 428
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ answers: { offersBatteries: true } })
      .expect(428);

    // Stale If-Match -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"99"')
      .send({ answers: { offersBatteries: true } })
      .expect(409);

    // Valid PATCH -> increments revision, sets rateCardUploadRequested
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"1"')
      .send({
        answers: {
          pricingModel: 'per_unit',
          offersBatteries: true,
          hasRateCard: true,
          leadChannel: 'whatsapp',
          whatsappNumber: '+923001234567',
        },
      })
      .expect(200);

    expect(patchRes.headers.etag).toBe('"2"');
    expect(patchRes.body.rateCardUploadRequested).toBe(true);
    expect(patchRes.body.graph.readyToRecommend).toBe(true);

    // Resume session
    const resumeRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(resumeRes.body.revision).toBe(2);

    // Complete onboarding atomically
    const completeRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/discovery-sessions/${sessionId}/complete`,
      )
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"2"')
      .send({
        templateId: 'solar-estimator',
        widgetName: 'Lahore Solar Calculator',
        widgetSlug: 'lahore-solar-calc',
        countryCode: 'PK',
        timezone: 'Asia/Karachi',
        currency: 'PKR',
        whatsappNumber: '+923001234567',
      })
      .expect(200);

    expect(completeRes.body.session.status).toBe('completed');
    expect(completeRes.body.widget.status).toBe('draft');
    expect(completeRes.body.widget.templateId).toBe('solar-estimator');
    expect(completeRes.body.profile.countryCode).toBe('PK');
    expect(completeRes.body.profile.profile.currency).toBe('PKR');

    // Reusing confirmed profile facts on a new session skips industryId and whatsappNumber
    const secondRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/discovery-sessions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ answers: { leadChannel: 'whatsapp' } })
      .expect(201);

    expect(secondRes.body.graph.prefilledFromProfile.industryId).toBe('solar');
    expect(secondRes.body.graph.prefilledFromProfile.whatsappNumber).toBe(
      '+923001234567',
    );
    expect(secondRes.body.graph.skippedQuestionIds).toContain('industryId');
    expect(secondRes.body.graph.skippedQuestionIds).toContain('whatsappNumber');
  });

  it('returns 410 GONE for expired discovery sessions', async () => {
    const createRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/discovery-sessions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ industryId: 'printing' })
      .expect(201);

    const row = prisma.discoverySessions.get(createRes.body.id);
    if (row) {
      row.expiresAt = new Date(Date.now() - 60_000);
    }

    const getRes = await request(app.getHttpServer())
      .get(
        `/api/v1/workspaces/${workspaceAId}/discovery-sessions/${createRes.body.id}`,
      )
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(410);

    expect(getRes.body.error.code).toBe('DISCOVERY_SESSION_EXPIRED');
  });
});
