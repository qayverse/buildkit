import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  CreateWorkspaceSchema,
  PaginationQuerySchema,
  UpdateBusinessProfileSchema,
  UuidSchema,
} from '../src/common/contracts';
import { parseWithZod } from '../src/common/zod-validation';

describe('API validation contracts', () => {
  it('keeps coercion, trimming and profile defaults', () => {
    expect(parseWithZod(PaginationQuerySchema, {})).toEqual({ limit: 25 });
    expect(parseWithZod(PaginationQuerySchema, { limit: '100' })).toEqual({ limit: 100 });
    expect(parseWithZod(UpdateBusinessProfileSchema, { legalName: '  Print  ' })).toEqual({
      legalName: 'Print',
      timezone: 'UTC',
      profile: {},
    });
    expect(UuidSchema.safeParse('not-a-uuid').success).toBe(false);
  });

  it('rejects extra properties and out-of-range inputs', () => {
    for (const limit of ['0', '101', '1.5', 'invalid']) {
      expect(() => parseWithZod(PaginationQuerySchema, { limit })).toThrow(BadRequestException);
    }
    expect(() =>
      parseWithZod(CreateWorkspaceSchema, {
        name: 'Test',
        slug: 'test',
        role: 'owner',
      }),
    ).toThrow(BadRequestException);
  });

  it('returns bounded validation details without reflecting a large input', () => {
    try {
      parseWithZod(CreateWorkspaceSchema, { name: 'x'.repeat(64000), slug: 'demo' });
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      expect(error.getResponse()).toEqual({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: [{ path: 'name', code: 'too_big' }],
      });
      return;
    }
    throw new Error('Oversized name accepted');
  });
});
