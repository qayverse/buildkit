import { BadRequestException } from '@nestjs/common';
import type { z, ZodTypeAny } from 'zod';

export function parseWithZod<TSchema extends ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (result.success) {
    return result.data;
  }

  throw new BadRequestException({
    code: 'VALIDATION_ERROR',
    message: 'Request validation failed',
    details: result.error.issues.map((issue) => ({
      path: issue.path.join('.') || 'body',
      code: issue.code,
    })),
  });
}
