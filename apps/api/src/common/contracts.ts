import { z } from 'zod';

export const WorkspaceStatusSchema = z.enum(['active', 'suspended', 'deleting']);
export type WorkspaceStatus = z.infer<typeof WorkspaceStatusSchema>;

export const MembershipRoleSchema = z.enum(['owner', 'admin', 'editor', 'analyst']);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const MembershipStatusSchema = z.enum(['active', 'disabled']);
export type MembershipStatus = z.infer<typeof MembershipStatusSchema>;

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  status: WorkspaceStatus;
}

export interface MembershipDto {
  id: string;
  userId: string;
  role: MembershipRole;
  status: MembershipStatus;
}

export interface SessionMembershipDto {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceStatus: WorkspaceStatus;
  role: MembershipRole;
  status: MembershipStatus;
}

export interface AuthSessionDto {
  user: {
    id: string;
    email: string | null;
    displayName: string | null;
  };
  memberships: SessionMembershipDto[];
  expiresAt: string;
}

export interface BusinessProfileDto {
  id: string;
  legalName: string;
  industryId: string | null;
  countryCode: string | null;
  timezone: string;
  profile: Record<string, unknown>;
  revision: number;
  updatedAt: string;
}

export interface PageDto<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ErrorDetailDto {
  path: string;
  code: string;
}

export interface ErrorEnvelopeDto {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: ErrorDetailDto[];
  };
}

export interface HealthDto {
  status: 'ok';
  service: 'api';
  timestamp: string;
}

export const UuidSchema = z.string().uuid();

export const SlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(63)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens');

export const CreateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    slug: SlugSchema,
  })
  .strict();

export type CreateWorkspaceInput = z.infer<typeof CreateWorkspaceSchema>;

export const UpdateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type UpdateWorkspaceInput = z.infer<typeof UpdateWorkspaceSchema>;

export const UpdateBusinessProfileSchema = z
  .object({
    legalName: z.string().trim().min(1).max(160),
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    countryCode: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/, 'countryCode must be ISO 3166-1 alpha-2')
      .nullable()
      .optional(),
    timezone: z.string().trim().min(1).max(64).default('UTC'),
    profile: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export type UpdateBusinessProfileInput = z.infer<typeof UpdateBusinessProfileSchema>;

export const PaginationQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export type PaginationQueryInput = z.infer<typeof PaginationQuerySchema>;
