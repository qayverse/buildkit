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

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const ANALYST_A = '33333333-3333-4333-8333-333333333333';
const DISABLED_USER = '44444444-4444-4444-8444-444444444444';

type SigningKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

describe('Two-tenant isolation, role authorization, and API foundation', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let privateKey: SigningKey;

  let tokenA: string;
  let tokenB: string;
  let tokenAnalystA: string;
  let tokenDisabled: string;

  let workspaceAId: string;
  let workspaceBId: string;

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

    // Seed disabled user to verify disabled-account rejection.
    await prisma.user.upsert({
      where: { id: DISABLED_USER },
      create: { id: DISABLED_USER, disabledAt: new Date() },
      update: {},
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(SupabaseJwtVerifier)
      .useValue(verifier)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    tokenA = await signUserToken(USER_A, 'owner-a@example.com');
    tokenB = await signUserToken(USER_B, 'owner-b@example.com');
    tokenAnalystA = await signUserToken(ANALYST_A, 'analyst-a@example.com');
    tokenDisabled = await signUserToken(DISABLED_USER, 'disabled@example.com');
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves GET /api/v1/health without authentication', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('api');
    expect(typeof res.body.timestamp).toBe('string');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('rejects unauthenticated and disabled-user requests with 401 envelope', async () => {
    const missingRes = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .expect(401);

    expect(missingRes.body.error.code).toBe('UNAUTHORIZED');
    expect(typeof missingRes.body.error.requestId).toBe('string');

    const disabledRes = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Authorization', `Bearer ${tokenDisabled}`)
      .expect(401);

    expect(disabledRes.body.error.code).toBe('USER_DISABLED');
  });

  it('creates isolated workspaces for Tenant A and Tenant B', async () => {
    const createA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Tenant Alpha', slug: 'tenant-alpha' })
      .expect(201);

    workspaceAId = createA.body.id;
    expect(createA.body.slug).toBe('tenant-alpha');
    expect(createA.body.status).toBe('active');

    const createB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Tenant Beta', slug: 'tenant-beta' })
      .expect(201);

    workspaceBId = createB.body.id;
    expect(workspaceBId).not.toBe(workspaceAId);

    // Duplicate slug is rejected with 409.
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Dup Alpha', slug: 'tenant-alpha' })
      .expect(409);

    expect(dupRes.body.error.code).toBe('WORKSPACE_SLUG_TAKEN');

    // Unknown fields are rejected with 400.
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Extra', slug: 'extra-ws', role: 'owner' })
      .expect(400);
  });

  it('scopes GET /auth/session and GET /workspaces to the caller memberships', async () => {
    const sessionA = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(sessionA.headers['cache-control']).toBe('no-store');
    expect(sessionA.body.user.id).toBe(USER_A);
    expect(sessionA.body.memberships).toHaveLength(1);
    expect(sessionA.body.memberships[0].workspaceId).toBe(workspaceAId);
    expect(sessionA.body.memberships[0].role).toBe('owner');

    const listB = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);

    expect(listB.body.items).toHaveLength(1);
    expect(listB.body.items[0].id).toBe(workspaceBId);

    // Tampered cursor must be rejected with 400.
    const badCursor = await request(app.getHttpServer())
      .get('/api/v1/workspaces?cursor=not-valid-base64')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(400);

    expect(badCursor.body.error.code).toBe('INVALID_CURSOR');
  });

  it('denies cross-tenant access with 404 (no tenant enumeration)', async () => {
    // Tenant B trying to read Tenant A workspace
    const getForeignWs = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    expect(getForeignWs.body.error.code).toBe('WORKSPACE_NOT_FOUND');

    // Tenant B trying to read Tenant A business profile
    const getForeignProfile = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);
    expect(getForeignProfile.body.error.code).toBe('WORKSPACE_NOT_FOUND');

    // Tenant B trying to mutate Tenant A business profile
    const patchForeignProfile = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenB}`)
      .set('If-Match', '"1"')
      .send({ legalName: 'Hijacked Corp', timezone: 'UTC', profile: {} })
      .expect(404);
    expect(patchForeignProfile.body.error.code).toBe('WORKSPACE_NOT_FOUND');

    // Tenant A trying to read Tenant B workspace
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);
  });

  it('enforces role authorization and If-Match optimistic concurrency', async () => {
    // Add ANALYST_A to Workspace A
    await prisma.user.upsert({
      where: { id: ANALYST_A },
      create: { id: ANALYST_A, displayName: 'Analyst A' },
      update: {},
    });
    await prisma.membership.create({
      data: {
        id: '55555555-5555-4555-8555-555555555555',
        workspaceId: workspaceAId,
        userId: ANALYST_A,
        role: 'analyst',
        status: 'active',
      },
    });

    // Analyst can read workspace and profile
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}`)
      .set('Authorization', `Bearer ${tokenAnalystA}`)
      .expect(200);

    const profileRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenAnalystA}`)
      .expect(200);

    expect(profileRes.headers.etag).toBe('"1"');
    expect(profileRes.body.revision).toBe(1);

    // Analyst cannot mutate profile -> 403 FORBIDDEN
    const analystPatch = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenAnalystA}`)
      .set('If-Match', '"1"')
      .send({ legalName: 'Analyst Edit', timezone: 'UTC', profile: {} })
      .expect(403);
    expect(analystPatch.body.error.code).toBe('INSUFFICIENT_ROLE');

    // Owner missing If-Match -> 428 PRECONDITION_REQUIRED
    const missingIfMatch = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ legalName: 'No Header', timezone: 'UTC', profile: {} })
      .expect(428);
    expect(missingIfMatch.body.error.code).toBe('PRECONDITION_REQUIRED');

    // Owner stale If-Match -> 409 REVISION_CONFLICT
    const staleIfMatch = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"99"')
      .send({ legalName: 'Stale', timezone: 'UTC', profile: {} })
      .expect(409);
    expect(staleIfMatch.body.error.code).toBe('REVISION_CONFLICT');

    // Owner valid If-Match -> 200 and revision increments
    const validPatch = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${workspaceAId}/profile`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('If-Match', '"1"')
      .send({
        legalName: 'Tenant Alpha LLC',
        countryCode: 'US',
        timezone: 'America/New_York',
        profile: { industry: 'construction' },
      })
      .expect(200);

    expect(validPatch.body.revision).toBe(2);
    expect(validPatch.headers.etag).toBe('"2"');
    expect(validPatch.body.legalName).toBe('Tenant Alpha LLC');
  });

  it('auto-provisions user record on first GET /auth/session login', async () => {
    const FIRST_LOGIN_USER = '55555555-5555-4555-8555-555555555555';
    expect(prisma.users.has(FIRST_LOGIN_USER)).toBe(false);

    const token = await signUserToken(FIRST_LOGIN_USER, 'first@example.com');
    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/session')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.user.id).toBe(FIRST_LOGIN_USER);
    expect(res.body.user.email).toBe('first@example.com');
    expect(res.body.memberships).toEqual([]);
    expect(prisma.users.has(FIRST_LOGIN_USER)).toBe(true);
  });
});
