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

describe('BE-10 Customer runtime, server recalculation, FR-19 add-ons, FR-21 i18n, and submissions', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let tokenOwner: string;
  let workspaceId: string;
  let widgetId: string;
  let versionChecksum: string;

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256');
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

    tokenOwner = await new SignJWT({ email: 'owner@example.com' })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-key-1' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setSubject(OWNER_A)
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(pair.privateKey);

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({ name: 'Lahore Solar Runtime', slug: 'lahore-solar-rt' })
      .expect(201);
    workspaceId = wsRes.body.id;

    const wRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({
        source: 'blank',
        name: 'Lahore Solar Quote',
        slug: 'lahore-solar-rt',
      })
      .expect(201);
    widgetId = wRes.body.id;

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/draft`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"1"')
      .send({
        schemaVersion: '1.0',
        currency: 'PKR',
        locale: 'en',
        fields: [
          {
            id: 'kw',
            label: 'System size (kW)',
            type: 'number',
            required: true,
            min: 3,
            defaultValue: 5,
          },
        ],
        pricing: {
          mode: 'per_unit',
          unitFieldId: 'kw',
          unitRate: 150000,
          baseFee: 30000,
          decimals: 0,
        },
        decisionRules: [
          {
            id: 'net-metering',
            condition: 'kw >= 5',
            outcomeType: 'addon',
            label: 'Net Metering Package',
            explanation: 'Sell excess electricity back to LESCO.',
            priceDelta: 45000,
          },
        ],
        leadCapture: {
          enabled: true,
          channel: 'whatsapp',
          whatsappNumber: '+923001234567',
          requireConsent: true,
          consentText: 'I agree to receive my solar estimate.',
        },
      })
      .expect(200);

    const cp = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/checkpoints`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/versions/${cp.body.id}/approve`,
      )
      .set('Authorization', `Bearer ${tokenOwner}`)
      .expect(200);

    const pub = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/publish`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"2"')
      .send({ versionId: cp.body.id })
      .expect(200);

    versionChecksum = pub.body.versionChecksum;
  });

  afterAll(async () => {
    await app.close();
  });

  it('evaluates server-side pricing, FR-19 add-ons, stale version check, and FR-21 RTL parity', async () => {
    // 1. Stale checksum -> 409 STALE_WIDGET_VERSION
    const stale = await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/evaluate')
      .send({
        inputs: { kw: 5 },
        versionChecksum: 'outdated-checksum',
      })
      .expect(409);
    expect(stale.body.error.code).toBe('STALE_WIDGET_VERSION');

    // 2. Evaluate in English without accepting add-on (5 * 150000 + 30000 = 780000)
    const evalEn = await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/evaluate')
      .send({
        inputs: { kw: 5 },
        versionChecksum,
        locale: 'en',
        declinedAddonIds: ['net-metering'],
      })
      .expect(200);

    const preview = await request(app.getHttpServer())
      .post('/api/v1/workspaces/' + workspaceId + '/widgets/' + widgetId + '/simulate')
      .set('Authorization', 'Bearer ' + tokenOwner)
      .send({ inputs: { kw: 5 } })
      .expect(200);
    expect(preview.body.sideEffectsRecorded).toBe(false);
    expect(preview.body.total).toBe(evalEn.body.total);
    expect(preview.body.breakdown).toEqual(evalEn.body.breakdown);
    expect(evalEn.body.total).toBe(780000);
    expect(evalEn.body.localeContract.direction).toBe('ltr');
    expect(evalEn.body.addonOffers).toHaveLength(1);
    expect(evalEn.body.addonOffers[0].declined).toBe(true);
    expect(evalEn.body.addonOffers[0].accepted).toBe(false);

    // 3. Evaluate in Urdu (RTL) with accepted add-on (780000 + 45000 = 825000)
    const evalUr = await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/evaluate')
      .send({
        inputs: { kw: 5 },
        versionChecksum,
        locale: 'ur',
        acceptedAddonIds: ['net-metering'],
      })
      .expect(200);

    expect(evalUr.body.total).toBe(825000);
    expect(evalUr.body.localeContract.direction).toBe('rtl');
    expect(evalUr.body.localeContract.bcp47).toBe('ur-PK');
    expect(evalUr.body.addonOffers[0].accepted).toBe(true);

    // 4. Locale contract endpoint
    const locAr = await request(app.getHttpServer())
      .get('/api/v1/public/locales/ar')
      .expect(200);
    expect(locAr.body.direction).toBe('rtl');
  });

  it('captures consented submissions idempotently with server recalculation, receipt, and WhatsApp URL', async () => {
    // Reject honeypot spam
    await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/submissions')
      .send({
        name: 'Bot',
        contact: 'bot@spam.com',
        inputs: { kw: 5 },
        versionChecksum,
        termsAccepted: true,
        honeypot: 'http://spam-link.com',
      })
      .expect(400);

    // Submit valid quote with Idempotency-Key
    const sub1 = await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/submissions')
      .set('Idempotency-Key', 'sub-key-123')
      .send({
        name: 'Hamza Tariq',
        contact: '+923009876543',
        inputs: { kw: 5 },
        versionChecksum,
        locale: 'ur',
        acceptedAddonIds: ['net-metering'],
        termsAccepted: true,
        consentVersion: '2026-12-v1',
      })
      .expect(201);

    expect(sub1.body.idempotentReplay).toBe(false);
    expect(sub1.body.total).toBe(825000);
    expect(sub1.body.receiptCode).toMatch(/^BK-[A-F0-9]{8}$/);
    expect(sub1.body.whatsappUrl).toContain('https://wa.me/923001234567?text=');

    // Duplicate submission with same Idempotency-Key returns same receipt without creating a second lead
    const leadsBefore = prisma.leads.size;
    const sub2 = await request(app.getHttpServer())
      .post('/api/v1/public/widgets/lahore-solar-rt/submissions')
      .set('Idempotency-Key', 'sub-key-123')
      .send({
        name: 'Hamza Tariq',
        contact: '+923009876543',
        inputs: { kw: 5 },
        versionChecksum,
        locale: 'ur',
        acceptedAddonIds: ['net-metering'],
        termsAccepted: true,
        consentVersion: '2026-12-v1',
      })
      .expect(201);

    expect(sub2.body.idempotentReplay).toBe(true);
    expect(sub2.body.submissionId).toBe(sub1.body.submissionId);
    expect(sub2.body.receiptCode).toBe(sub1.body.receiptCode);
    expect(prisma.leads.size).toBe(leadsBefore);
  });
});
