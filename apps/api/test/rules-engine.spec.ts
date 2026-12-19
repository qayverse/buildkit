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
import { addMoney, multiplyMoney, roundDecimal } from '../src/rules/decimal';
import { evaluateExpression, RulesEngineError } from '../src/rules/expression';
import {
  evaluateWidgetRules,
  type RulesWidgetConfig,
  validateWidgetRulesConfig,
} from '../src/rules/rules-engine';
import { InMemoryPrismaService } from './helpers/in-memory-prisma';

describe('BE-07 Deterministic rules and pricing engine', () => {
  describe('Decimal & rounding policy', () => {
    it('avoids IEEE-754 floating point drift and honors rounding modes', () => {
      expect(addMoney(0.1, 0.2)).toBe(0.3);
      expect(multiplyMoney(100, 0.2)).toBe(20);
      expect(roundDecimal(1.005, 2, 'half_up')).toBe(1.01);
      expect(roundDecimal(2.5, 0, 'half_even')).toBe(2);
      expect(roundDecimal(3.5, 0, 'half_even')).toBe(4);
      expect(roundDecimal(10.01, 1, 'ceil')).toBe(10.1);
      expect(roundDecimal(10.09, 1, 'floor')).toBe(10.0);
    });
  });

  describe('Safe AST expression evaluator & safety guards', () => {
    it('evaluates arithmetic, logic, and whitelisted functions deterministically', () => {
      expect(
        evaluateExpression('round(clamp(bill / 10000, 3, 20) * rate + base, 2)', {
          bill: 45000,
          rate: 150000,
          base: 25000,
        }),
      ).toBe(700000);

      expect(
        evaluateExpression('if(backup && kw >= 5, 250000, 0)', {
          backup: true,
          kw: 8,
        }),
      ).toBe(250000);
    });

    it('rejects division by zero, type mismatches, unknown functions, and excessive depth', () => {
      expect(() => evaluateExpression('10 / 0', {})).toThrowError(
        RulesEngineError,
      );
      try {
        evaluateExpression('10 / 0', {});
      } catch (e) {
        expect((e as RulesEngineError).code).toBe('DIVISION_BY_ZERO');
      }

      try {
        evaluateExpression('"abc" + 5', {});
      } catch (e) {
        expect((e as RulesEngineError).code).toBe('TYPE_MISMATCH');
      }

      try {
        evaluateExpression('eval("1+1")', {});
      } catch (e) {
        expect((e as RulesEngineError).code).toBe('UNKNOWN_FUNCTION');
      }

      const deepExpr = '('.repeat(30) + '1' + ')'.repeat(30);
      try {
        evaluateExpression(deepExpr, {});
      } catch (e) {
        expect((e as RulesEngineError).code).toBe('EXPRESSION_DEPTH_EXCEEDED');
      }
    });

    it('detects direct and indirect cycles in derived variables', () => {
      const result = validateWidgetRulesConfig({
        derivedVariables: [
          { id: 'a', formula: 'b + 1' },
          { id: 'b', formula: 'a * 2' },
        ],
      });
      expect(result.valid).toBe(false);
      expect(result.errors[0]?.code).toBe('CYCLE_DETECTED');
    });
  });

  describe('Golden business fixtures & property checks', () => {
    it('evaluates Lahore Solar fixture with lookup table, derived kW, conditional visibility, and decisions', () => {
      const solarConfig: RulesWidgetConfig = {
        currency: 'PKR',
        sections: [
          { id: 'usage', title: 'Electricity Usage', fieldIds: ['monthlyBill', 'city'] },
          {
            id: 'backup_sec',
            title: 'Backup Options',
            fieldIds: ['backup', 'batteryType'],
            visibleWhen: 'monthlyBill >= 15000',
          },
        ],
        fields: [
          { id: 'monthlyBill', label: 'Monthly Bill (PKR)', type: 'number', required: true, min: 5000 },
          { id: 'city', label: 'City', type: 'select', required: true },
          { id: 'backup', label: 'Require Battery Backup', type: 'boolean', defaultValue: false },
          {
            id: 'batteryType',
            label: 'Battery Type',
            type: 'select',
            required: true,
            visibleWhen: 'backup == true',
            options: [
              { value: 'lithium', label: 'Lithium Pack', priceDelta: 250000 },
              { value: 'tubular', label: 'Tubular Pack', priceDelta: 120000 },
            ],
          },
        ],
        lookupTables: [
          {
            id: 'cityInstallFee',
            keyFieldId: 'city',
            mode: 'exact',
            rows: [
              { match: { city: 'lahore' }, value: 30000 },
              { match: { city: 'karachi' }, value: 45000 },
            ],
            defaultValue: 50000,
          },
        ],
        derivedVariables: [
          { id: 'recommendedKw', formula: 'max(3, ceil(monthlyBill / 10000))' },
        ],
        pricing: {
          mode: 'formula',
          formula: 'recommendedKw * 140000 + cityInstallFee',
          decimals: 0,
        },
        decisionRules: [
          {
            id: 'hybrid-rec',
            condition: 'backup == true && recommendedKw >= 5',
            outcomeType: 'recommend',
            label: 'Hybrid Inverter Recommended',
            explanation: '5kW+ systems with backup perform best with a hybrid inverter.',
          },
        ],
      };

      // Case 1: Backup disabled -> batteryType hidden & not required
      const resNoBackup = evaluateWidgetRules(solarConfig, {
        monthlyBill: 45000,
        city: 'lahore',
        backup: false,
      });
      expect(resNoBackup.derivedValues.recommendedKw).toBe(5);
      expect(resNoBackup.visibleFieldIds).not.toContain('batteryType');
      expect(resNoBackup.validationErrors).toEqual([]);
      expect(resNoBackup.total).toBe(5 * 140000 + 30000); // 730000

      // Case 2: Backup enabled -> batteryType visible & required, decision triggers
      const resMissingBattery = evaluateWidgetRules(solarConfig, {
        monthlyBill: 45000,
        city: 'lahore',
        backup: true,
      });
      expect(resMissingBattery.visibleFieldIds).toContain('batteryType');
      expect(resMissingBattery.validationErrors).toHaveLength(1);
      expect(resMissingBattery.decisions[0]?.id).toBe('hybrid-rec');

      // Case 3: Full valid with lithium battery
      const resWithLithium = evaluateWidgetRules(solarConfig, {
        monthlyBill: 45000,
        city: 'lahore',
        backup: true,
        batteryType: 'lithium',
      });
      expect(resWithLithium.total).toBe(5 * 140000 + 30000 + 250000); // 980000
    });

    it('computes progressive slab pricing monotonically and deterministically', () => {
      const printingSlabConfig: RulesWidgetConfig = {
        currency: 'USD',
        fields: [{ id: 'copies', label: 'Copies', type: 'number', required: true }],
        pricing: {
          mode: 'tiered',
          tierMode: 'progressive',
          unitFieldId: 'copies',
          decimals: 2,
          tiers: [
            { upTo: 100, unitRate: 0.5 },
            { upTo: 500, unitRate: 0.35 },
            { upTo: null, unitRate: 0.2 },
          ],
        },
      };

      // 650 copies: 100*0.50 (50) + 400*0.35 (140) + 150*0.20 (30) = 220.00
      const r1 = evaluateWidgetRules(printingSlabConfig, { copies: 650 });
      const r2 = evaluateWidgetRules(printingSlabConfig, { copies: 650 });
      expect(r1.total).toBe(220);
      expect(r1).toEqual(r2);

      // Monotonicity property across increasing quantities
      let prev = 0;
      for (const qty of [1, 50, 100, 101, 250, 500, 501, 1000, 2500]) {
        const res = evaluateWidgetRules(printingSlabConfig, { copies: qty });
        expect(res.total).toBeGreaterThanOrEqual(prev);
        prev = res.total;
      }
    });
  });

  describe('API validate-rules & simulate integration', () => {
    let app: INestApplication;
    let prisma: InMemoryPrismaService;
    let tokenA: string;
    let workspaceAId: string;
    let widgetId: string;

    beforeAll(async () => {
      const pair = await generateKeyPair('ES256');
      const publicJwk: JWK = await exportJWK(pair.publicKey);
      publicJwk.kid = 'test-key-1';
      publicJwk.alg = 'ES256';
      publicJwk.use = 'sig';

      const verifier = new SupabaseJwtVerifier({
        config: {
          issuer: 'https://test-project.supabase.co/auth/v1',
          audience: 'authenticated',
          jwksUri: 'https://test-project.supabase.co/auth/v1/.well-known/jwks.json',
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

      tokenA = await new SignJWT({ email: 'owner@example.com' })
        .setProtectedHeader({ alg: 'ES256', kid: 'test-key-1' })
        .setIssuer('https://test-project.supabase.co/auth/v1')
        .setAudience('authenticated')
        .setSubject('11111111-1111-4111-8111-111111111111')
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(pair.privateKey);

      const wsRes = await request(app.getHttpServer())
        .post('/api/v1/workspaces')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Rules Test WS', slug: 'rules-test-ws' })
        .expect(201);
      workspaceAId = wsRes.body.id;

      const wRes = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceAId}/widgets`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ source: 'blank', name: 'Formula Tool', slug: 'formula-tool' })
        .expect(201);
      widgetId = wRes.body.id;
    });

    afterAll(async () => {
      await app.close();
    });

    it('validates rules and rejects cycles via /validate-rules', async () => {
      const bad = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/validate-rules`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          derivedVariables: [
            { id: 'x', formula: 'y + 1' },
            { id: 'y', formula: 'x + 1' },
          ],
        })
        .expect(200);

      expect(bad.body.valid).toBe(false);
      expect(bad.body.errors[0].code).toBe('CYCLE_DETECTED');

      const good = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceAId}/widgets/${widgetId}/validate-rules`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          pricing: { mode: 'formula', formula: 'qty * 25 + 100' },
        })
        .expect(200);

      expect(good.body.valid).toBe(true);
      expect(good.body.errors).toEqual([]);
    });
  });
});
