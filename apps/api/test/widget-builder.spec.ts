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

describe('BE-06 Universal widget schema, builder persistence, and FR-16 simulation', () => {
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
      .send({ name: 'Lahore Solar Studio', slug: 'lahore-solar-studio' })
      .expect(201);

    workspaceAId = wsRes.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes canonical UniversalWidgetSchema JSON Schema', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/schemas/universal-widget')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(res.body.type).toBe('object');
    expect(res.body.properties).toHaveProperty('fields');
    expect(res.body.properties).toHaveProperty('sections');
    expect(res.body.properties).toHaveProperty('pricing');
    expect(res.body.properties).toHaveProperty('branding');
    expect(res.body.properties).toHaveProperty('leadCapture');
  });

  it('supports draft autosave with ETag CAS, checkpoints/undo, and side-effect-free FR-16 simulation', async () => {
    const createRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        source: 'blank',
        name: 'Solar Quote Builder',
        slug: 'solar-quote-builder',
      })
      .expect(201);

    const widgetId = createRes.body.id as string;

    const validDraft = {
      schemaVersion: '1.0',
      currency: 'PKR',
      locale: 'ur',
      sections: [
        {
          id: 'step-1',
          title: 'System size',
          fieldIds: ['kw', 'battery'],
        },
      ],
      fields: [
        {
          id: 'kw',
          label: 'System size (kW)',
          type: 'number',
          required: true,
          min: 3,
          max: 50,
          defaultValue: 5,
        },
        {
          id: 'battery',
          label: 'Battery backup',
          type: 'select',
          required: false,
          options: [
            { value: 'none', label: 'No battery', priceDelta: 0 },
            { value: 'lithium', label: 'Lithium backup', priceDelta: 250000 },
          ],
        },
      ],
      pricing: {
        mode: 'per_unit',
        unitFieldId: 'kw',
        unitRate: 150000,
        baseFee: 25000,
        rangeSpreadPercent: 10,
      },
      results: {
        headline: 'Estimated solar cost',
        showBreakdown: true,
        showRange: true,
        ctaLabel: 'Send on WhatsApp',
      },
      branding: {
        primaryColor: '#0F172A',
        accentColor: '#16A34A',
        showPoweredBy: true,
      },
      leadCapture: {
        enabled: true,
        channel: 'whatsapp',
        whatsappNumber: '+923001234567',
        requireConsent: true,
        consentText: 'I agree to receive my solar quote.',
      },
    };

    // Missing If-Match -> 428
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/draft`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(validDraft)
      .expect(428);

    // Stale If-Match -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/draft`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"99"')
      .send(validDraft)
      .expect(409);

    // Invalid schema -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/draft`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"1"')
      .send({ ...validDraft, currency: 'invalid' })
      .expect(400);

    // Valid autosave -> revision 2
    const savedRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/draft`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"1"')
      .send(validDraft)
      .expect(200);

    expect(savedRes.headers.etag).toBe('"2"');
    expect(savedRes.body.config.currency).toBe('PKR');

    // Save checkpoint v2
    const cpRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/checkpoints`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(201);
    expect(cpRes.body.versionNumber).toBe(2);

    // Restore checkpoint v1 (undo) -> revision 3
    const undoRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/checkpoints/1/restore`,
      )
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"2"')
      .expect(200);
    expect(undoRes.headers.etag).toBe('"3"');
    expect(undoRes.body.config.fields).toEqual([]);

    // Restore checkpoint v2 back -> revision 4
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/checkpoints/2/restore`,
      )
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"3"')
      .expect(200);

    // Live Sample Customer Mode (FR-16) - strictly side-effect-free
    const eventsBefore = prisma.workspaceEvents.size;
    const leadsBefore = prisma.leads.size;
    const analyticsBefore = prisma.analyticsEvents.size;

    const simRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/simulate`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ inputs: { kw: 5, battery: 'lithium' } })
      .expect(200);

    // 5 * 150000 + 25000 + 250000 = 1025000
    expect(simRes.body.isSample).toBe(true);
    expect(simRes.body.sideEffectsRecorded).toBe(false);
    expect(simRes.body.currency).toBe('PKR');
    expect(simRes.body.total).toBe(1025000);
    expect(simRes.body.rangeMin).toBe(922500);
    expect(simRes.body.rangeMax).toBe(1127500);
    expect(simRes.body.validationErrors).toEqual([]);

    // Zero production side effects verified
    expect(prisma.workspaceEvents.size).toBe(eventsBefore);
    expect(prisma.leads.size).toBe(leadsBefore);
    expect(prisma.analyticsEvents.size).toBe(analyticsBefore);

    // Cross-tenant denial
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/simulate`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ inputs: { kw: 5 } })
      .expect(404);
  });
});
