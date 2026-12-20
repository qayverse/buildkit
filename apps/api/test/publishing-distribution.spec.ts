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
const EDITOR_A = '33333333-3333-4333-8333-333333333333';

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

describe('BE-09 Review, approval, publishing, distribution, and FR-17 client approval', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let privateKey: SigningKey;
  let tokenOwner: string;
  let tokenEditor: string;
  let workspaceId: string;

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

    tokenOwner = await signUserToken(OWNER_A, 'owner@example.com');
    tokenEditor = await signUserToken(EDITOR_A, 'editor@example.com');

    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({ name: 'Lahore Solar', slug: 'lahore-solar-pub' })
      .expect(201);
    workspaceId = wsRes.body.id;

    await prisma.user.upsert({
      where: { id: EDITOR_A },
      create: { id: EDITOR_A },
      update: {},
    });
    await prisma.membership.create({
      data: {
        id: '99999999-9999-4999-8999-999999999992',
        workspaceId,
        userId: EDITOR_A,
        role: 'editor',
        status: 'active',
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['solar-estimator'])('keeps %s available privately only', async (templateId) => {
    const path = '/api/v1/workspaces/' + workspaceId + '/widgets';
    const auth = 'Bearer ' + tokenOwner;
    const { body } = await request(app.getHttpServer())
      .post(path).set('Authorization', auth)
      .send({ source: 'template', templateId, name: templateId, slug: templateId + '-demo' })
      .expect(201);
    await request(app.getHttpServer())
      .post(path + '/' + body.id + '/versions/' + body.versions[0].id + '/approve')
      .set('Authorization', auth).expect(400);
  });

  it('enforces approval, publish race protection, allowlisted public projection, CSP, unpublish, and rollback', async () => {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets`)
      .set('Authorization', `Bearer ${tokenEditor}`)
      .send({
        source: 'template',
        templateId: 'printing-quote',
        name: 'Printing Quote',
        slug: 'printing-quote-pub',
      })
      .expect(201);

    const widgetId = created.body.id as string;
    const v1Id = created.body.versions[0].id as string;

    // Cannot publish unapproved version -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/publish`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"1"')
      .send({ versionId: v1Id })
      .expect(409);

    // Editor cannot approve version -> 403
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/versions/${v1Id}/approve`,
      )
      .set('Authorization', `Bearer ${tokenEditor}`)
      .expect(403);

    // Owner approves v1
    const approvedV1 = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/versions/${v1Id}/approve`,
      )
      .set('Authorization', `Bearer ${tokenOwner}`)
      .expect(200);
    expect(approvedV1.body.status).toBe('approved');

    // Stale publish -> 409
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/publish`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"99"')
      .send({ versionId: v1Id })
      .expect(409);

    // Valid publish -> returns publicUrl, embedScript, iframeCode, qrDestinationUrl
    const pub1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/publish`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"1"')
      .send({
        versionId: v1Id,
        allowedEmbedOrigins: ['https://shop.lahoresolar.pk'],
      })
      .expect(200);

    expect(pub1.body.publicUrl).toContain('/w/printing-quote-pub');
    expect(pub1.body.qrDestinationUrl).toContain('src=qr');
    expect(pub1.body.embedScript).toContain('data-slug="printing-quote-pub"');
    expect(pub1.body.iframeCode).toContain('<iframe');

    // Public projection strips workspaceId / internal metadata & sets CSP frame-ancestors
    const publicRes = await request(app.getHttpServer())
      .get('/api/v1/public/widgets/printing-quote-pub')
      .expect(200);

    expect(publicRes.headers['content-security-policy']).toContain(
      'https://shop.lahoresolar.pk',
    );
    expect(publicRes.body.slug).toBe('printing-quote-pub');
    expect(publicRes.body.versionNumber).toBe(1);
    expect(publicRes.body.isPreview).toBe(false);
    expect(publicRes.body).not.toHaveProperty('workspaceId');
    expect(publicRes.body).not.toHaveProperty('createdByUserId');

    const path = '/api/v1/workspaces/' + workspaceId + '/widgets/' + widgetId;
    const auth = 'Bearer ' + tokenOwner;
    const publicPath = '/api/v1/public/widgets/printing-quote-pub';
    const quote = async (total: number) => {
      const response = await request(app.getHttpServer()).post(publicPath + '/evaluate')
        .send({ inputs: { quantity: 100 } }).expect(200);
      expect(response.body.total).toBe(total);
    };
    await quote(30);
    const updated = { ...created.body.config, pricing: { ...created.body.config.pricing, unitRate: 0.24 } };
    const sample = await request(app.getHttpServer()).post(path + '/simulate')
      .set('Authorization', auth).send({ inputs: { quantity: 100 }, configOverride: updated }).expect(200);
    expect(sample.body.total).toBe(34);
    expect(sample.body.sideEffectsRecorded).toBe(false);
    await request(app.getHttpServer()).put(path + '/draft')
      .set('Authorization', auth).set('If-Match', '"2"').send(updated).expect(200);
    await quote(30);

    // Create v2, approve, publish, then rollback to v1
    const cp2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/checkpoints`)
      .set('Authorization', `Bearer ${tokenEditor}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/versions/${cp2.body.id}/approve`,
      )
      .set('Authorization', `Bearer ${tokenOwner}`)
      .expect(200);

    const updatedRelease = await request(app.getHttpServer()).post(path + '/publish')
      .set('Authorization', auth).set('If-Match', '"3"')
      .send({ versionId: cp2.body.id })
      .expect(200);

    await quote(34);
    const submit = () => request(app.getHttpServer()).post(publicPath + '/submissions')
      .set('Idempotency-Key', 'print-test-order')
      .send({ inputs: { quantity: 100 }, versionChecksum: updatedRelease.body.versionChecksum,
        name: 'Sample Buyer', contact: 'buyer@example.com', termsAccepted: true }).expect(201);
    const receipt = await submit();
    expect(receipt.body.total).toBe(34);
    expect((await submit()).body.receiptCode).toBe(receipt.body.receiptCode);
    const rolledBack = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/rollback`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"4"')
      .send({ targetVersionId: v1Id })
      .expect(200);
    expect(rolledBack.body.versionNumber).toBe(1);

    await quote(30);
    // Unpublish -> public endpoint returns 404
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/unpublish`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .set('If-Match', '"5"')
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/public/widgets/printing-quote-pub')
      .expect(404);
  });

  it('quotes solar packages and keeps WhatsApp-only requests out of the inbox', async () => {
    const auth = 'Bearer ' + tokenOwner;
    const base = '/api/v1/workspaces/' + workspaceId + '/widgets';
    const post = (path: string) => request(app.getHttpServer()).post(path).set('Authorization', auth);
    const create = await post(base).send({
      source: 'template', templateId: 'solar-package-demo', slug: 'sample-solar', name: 'Solar demo',
      config: { leadCapture: { enabled: true, direct: true, channel: 'whatsapp', whatsappNumber: '+12025550123' } },
    }).expect(201);
    const path = base + '/' + create.body.id;
    const versionId = create.body.versions[0].id;
    await post(path + '/versions/' + versionId + '/approve').expect(200);
    const pub = await post(path + '/publish').set('If-Match', '"1"').send({ versionId }).expect(200);
    const url = '/api/v1/public/widgets/sample-solar';
    const inputs = { monthlyBill: 25000, backupRequired: false };
    const result = await request(app.getHttpServer()).post(url + '/evaluate').send({ inputs }).expect(200);
    expect(result.body.total).toBe(500000);
    expect(result.body.sampleKW).toBe(5);
    expect(new URL(result.body.whatsappUrl).searchParams.get('text')).toContain('500,000');
    const backup = await request(app.getHttpServer()).post(url + '/evaluate').send({ inputs: { ...inputs, backupRequired: true } }).expect(200);
    expect(backup.body.total).toBe(750000);
    await request(app.getHttpServer()).post(url + '/submissions').send({
      inputs, versionChecksum: pub.body.versionChecksum, name: 'Test User', contact: 'demo@example.com', termsAccepted: true,
    }).expect(400);
    await post(path + '/unpublish').set('If-Match', '"2"').expect(200);
  });

  it('creates, edits and publishes a manual tool with the same price in preview, WhatsApp and Leads', async () => {
    const base = '/api/v1/workspaces/' + workspaceId + '/widgets';
    const auth = 'Bearer ' + tokenOwner;
    const post = (path: string) => request(app.getHttpServer()).post(path).set('Authorization', auth);
    const config = {
      manual: { feeLabel: 'Venue' }, currency: 'PKR', pricing: { baseFee: 100 },
      fields: [
        { id: 'q1', label: 'Guests', type: 'number', required: true, step: 1, min: 1, max: 500 },
        { id: 'q2', label: 'Menu', type: 'radio', required: true, chargeBy: 'q1', options: [{ value: 'o1', label: 'Gold', priceDelta: 2650 }] },
      ],
      leadCapture: { enabled: true, direct: true, channel: 'both', whatsappNumber: '+12025550123' },
    };
    const payload = { name: 'Custom venue', slug: 'custom-venue', source: 'blank', config };
    await request(app.getHttpServer()).post(base).send(payload).expect(401);
    const created = await post(base).send(payload).expect(201);
    const path = base + '/' + created.body.id;
    config.pricing.baseFee = 150000;
    const save = () => request(app.getHttpServer()).put(path + '/draft').set('Authorization', auth).set('If-Match', '"1"').send(config);
    await save().expect(200);
    await save().expect(409);
    const inputs = { q1: 300, q2: 'o1' };
    const preview = await post(path + '/simulate').send({inputs}).expect(200);
    expect(preview.body.total).toBe(945000);
    const version = await post(path + '/checkpoints').expect(201);
    await post(path + '/versions/' + version.body.id + '/approve').expect(200);
    const release = await post(path + '/publish').set('If-Match', '"2"').send({versionId:version.body.id}).expect(200);
    const url = '/api/v1/public/widgets/custom-venue';
    const result = await request(app.getHttpServer()).post(url + '/evaluate').send({inputs}).expect(200);
    expect(result.body.total).toBe(945000);
    expect(new URL(result.body.whatsappUrl).searchParams.get('text')).toContain('Menu: Gold');
    const send = (q2: string) => request(app.getHttpServer()).post(url + '/submissions').set('Idempotency-Key', 'custom-venue-demo-1').send({inputs:{...inputs,q2},versionChecksum:release.body.versionChecksum,name:'Demo Guest',contact:'+12025550124',termsAccepted:true});
    await send('invalid').expect(400);
    const receipt = await send('o1').expect(201);
    expect(prisma.leads.get(receipt.body.submissionId)?.quoteTotal).toBe(945000);
    const detail = await request(app.getHttpServer()).get('/api/v1/workspaces/' + workspaceId + '/leads/' + receipt.body.submissionId).set('Authorization', auth).expect(200);
    expect(detail.body.displayAnswers.q2).toBe('Gold');
    await post(path + '/unpublish').set('If-Match','"3"').expect(200);
  });

  it('publishes reviewed venue rates and stores the same total as the WhatsApp enquiry', async () => {
    const auth = 'Bearer ' + tokenOwner;
    const base = '/api/v1/workspaces/' + workspaceId + '/widgets';
    const create = await request(app.getHttpServer()).post(base).set('Authorization', auth)
      .send({ source: 'template', templateId: 'wedding-marquee', slug: 'noor-demo', name: 'Noor Marquee' }).expect(201);
    const path = base + '/' + create.body.id;
    const inputs = { event: 'Walima', date: '2099-02-14', slot: 'Evening', guests: 300, menu: 'Gold', extras: ['Premium decor', 'Sound system', 'Valet parking'] };
    const simulate = (values: object) => request(app.getHttpServer()).post(path + '/simulate').set('Authorization', auth).send({ inputs: values }).expect(200);
    const example = await simulate(inputs);
    expect(example.body.validationErrors).toEqual([]);
    expect(example.body.total).toBe(1065000);
    for (const invalid of [{guests:149},{guests:801},{guests:300.5},{date:'2000-01-01'},{date:'2099-02-31'},{menu:'Other'},{extras:['Valet parking','Valet parking']}]) {
      expect((await simulate({...inputs,...invalid})).body.validationErrors.length).toBeGreaterThan(0);
    }
    const config = create.body.config;
    config.leadCapture.channel = 'both';
    config.leadCapture.whatsappNumber = '+12025550123';
    await request(app.getHttpServer()).put(path+'/draft').set('Authorization',auth).set('If-Match','"1"').send(config).expect(200);
    const checkpoint = await request(app.getHttpServer()).post(path+'/checkpoints').set('Authorization',auth).expect(201);
    await request(app.getHttpServer()).post(path+'/versions/'+checkpoint.body.id+'/approve').set('Authorization',auth).expect(200);
    const release = await request(app.getHttpServer()).post(path+'/publish').set('Authorization',auth).set('If-Match','"2"').send({versionId:checkpoint.body.id}).expect(200);
    const url = '/api/v1/public/widgets/noor-demo';
    const quote = await request(app.getHttpServer()).post(url+'/evaluate').send({inputs}).expect(200);
    expect(quote.body.total).toBe(1065000);
    const receipt = await request(app.getHttpServer()).post(url+'/submissions').set('Idempotency-Key','noor-inquiry-001').send({inputs,versionChecksum:release.body.versionChecksum,name:'Example Customer',contact:'+12025550124',notes:'Outside seating',termsAccepted:true}).expect(201);
    expect(receipt.body.total).toBe(1065000);
    const summary = new URL(receipt.body.whatsappUrl).searchParams.get('text');
    for(const word of ['Walima','Gold','2099-02-14','Evening','300','1,065,000','Outside seating','Valet parking']) expect(summary).toContain(word);
    expect(prisma.leads.get(receipt.body.submissionId)?.quoteTotal).toBe(1065000);
  });

  it('supports expiring/revocable preview links and FR-17 shareable client approval without granting publish authority', async () => {
    const created = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({
        source: 'blank',
        name: 'Client Review Tool',
        slug: 'client-review-tool',
      })
      .expect(201);

    const widgetId = created.body.id as string;
    const v1Id = created.body.versions[0].id as string;

    // Preview link
    const previewCreated = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/preview-links`)
      .set('Authorization', `Bearer ${tokenEditor}`)
      .send({ versionId: v1Id, expiresInHours: 24 })
      .expect(201);

    const previewRes = await request(app.getHttpServer())
      .get(`/api/v1/public/previews/${previewCreated.body.token}`)
      .expect(200);
    expect(previewRes.body.isPreview).toBe(true);
    expect(previewRes.body.slug).toBe('client-review-tool');

    // Revoke preview link -> 410 GONE
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${workspaceId}/preview-links/${previewCreated.body.id}`)
      .set('Authorization', `Bearer ${tokenEditor}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/public/previews/${previewCreated.body.token}`)
      .expect(410);

    // FR-17 Shareable client approval
    const approvalCreated = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/widgets/${widgetId}/client-approvals`)
      .set('Authorization', `Bearer ${tokenEditor}`)
      .send({
        versionId: v1Id,
        invitedEmail: 'client@lahorebiz.pk',
        termsVersion: '2026-12-v1',
        expiresInHours: 48,
      })
      .expect(201);

    expect(approvalCreated.body.canPublish).toBe(false);

    // Wrong email cannot approve -> 403
    await request(app.getHttpServer())
      .post(
        `/api/v1/public/client-approvals/${approvalCreated.body.token}/respond`,
      )
      .send({
        email: 'imposter@evil.com',
        decision: 'approved',
        termsAccepted: true,
      })
      .expect(403);

    // Invited client approves with terms consent
    const approved = await request(app.getHttpServer())
      .post(
        `/api/v1/public/client-approvals/${approvalCreated.body.token}/respond`,
      )
      .send({
        email: 'client@lahorebiz.pk',
        decision: 'approved',
        termsAccepted: true,
        notes: 'Rates look accurate.',
      })
      .expect(200);

    expect(approved.body.status).toBe('approved');
    expect(approved.body.canPublish).toBe(false);

    // Verify client approval did NOT auto-publish the widget
    await request(app.getHttpServer())
      .get('/api/v1/public/widgets/client-review-tool')
      .expect(404);
  });
});
