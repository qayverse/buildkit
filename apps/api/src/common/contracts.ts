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

export const DiscoverySessionStatusSchema = z.enum([
  'in_progress',
  'completed',
  'abandoned',
]);
export type DiscoverySessionStatus = z.infer<
  typeof DiscoverySessionStatusSchema
>;

export const WidgetStatusSchema = z.enum(['draft', 'published', 'archived']);
export type WidgetStatus = z.infer<typeof WidgetStatusSchema>;

export const TemplateGoalSchema = z.enum([
  'quote',
  'estimate',
  'recommend',
  'eligibility',
]);
export type TemplateGoal = z.infer<typeof TemplateGoalSchema>;

export interface TemplateSummaryDto {
  id: string;
  version: string;
  title: string;
  description: string;
  goal: TemplateGoal;
  industryIds: string[];
  unit: string;
  defaultCurrency: string;
}

export interface TemplateRecommendationDto {
  templateId: string;
  version: string;
  title: string;
  goal: TemplateGoal;
  score: number;
  matched: boolean;
  reasons: string[];
}

export interface AdaptiveQuestionDto {
  id: string;
  prompt: string;
  type: 'select' | 'boolean' | 'text' | 'number';
  options?: { value: string; label: string }[];
  required: boolean;
  unit?: string;
}

export interface AdaptiveGraphStateDto {
  graphVersion: string;
  nextQuestions: AdaptiveQuestionDto[];
  skippedQuestionIds: string[];
  prefilledFromProfile: Record<string, unknown>;
  answeredCount: number;
  remainingCount: number;
  readyToRecommend: boolean;
}

export interface DiscoverySessionDto {
  id: string;
  workspaceId: string;
  status: DiscoverySessionStatus;
  industryId: string | null;
  graphVersion: string;
  answers: Record<string, unknown>;
  recommendedTemplateId: string | null;
  rateCardUploadRequested: boolean;
  completedWidgetId: string | null;
  revision: number;
  expiresAt: string;
  updatedAt: string;
  graph: AdaptiveGraphStateDto;
  recommendations: TemplateRecommendationDto[];
}

export interface WidgetDraftDto {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  templateId: string;
  templateVersion: string;
  status: WidgetStatus;
  config: Record<string, unknown>;
  revision: number;
  updatedAt: string;
}

export interface CompleteOnboardingResponseDto {
  session: DiscoverySessionDto;
  profile: BusinessProfileDto;
  widget: WidgetDraftDto;
}

export const TemplateQuerySchema = z
  .object({
    industryId: z.string().trim().min(1).max(80).optional(),
    goal: TemplateGoalSchema.optional(),
  })
  .strict();
export type TemplateQueryInput = z.infer<typeof TemplateQuerySchema>;

export const CreateDiscoverySessionSchema = z
  .object({
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    answers: z.record(z.string(), z.unknown()).default({}),
    rateCardUploadRequested: z.boolean().default(false),
  })
  .strict();
export type CreateDiscoverySessionInput = z.infer<
  typeof CreateDiscoverySessionSchema
>;

export const UpdateDiscoverySessionSchema = z
  .object({
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    answers: z.record(z.string(), z.unknown()).default({}),
    recommendedTemplateId: z.string().trim().min(1).max(80).nullable().optional(),
    rateCardUploadRequested: z.boolean().optional(),
    status: z.enum(['in_progress', 'abandoned']).optional(),
  })
  .strict();
export type UpdateDiscoverySessionInput = z.infer<
  typeof UpdateDiscoverySessionSchema
>;

export const RecommendTemplatesSchema = z
  .object({
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    goal: TemplateGoalSchema.optional(),
    pricingModel: z.enum(['per_unit', 'tiered', 'package']).optional(),
    hasRateCard: z.boolean().optional(),
  })
  .strict();
export type RecommendTemplatesInput = z.infer<typeof RecommendTemplatesSchema>;

export const CompleteOnboardingSchema = z
  .object({
    templateId: z.string().trim().min(1).max(80),
    widgetName: z.string().trim().min(1).max(120),
    widgetSlug: SlugSchema,
    legalName: z.string().trim().min(1).max(160).optional(),
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    countryCode: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/, 'countryCode must be ISO 3166-1 alpha-2')
      .nullable()
      .optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    currency: z.string().trim().regex(/^[A-Z]{3}$/).optional(),
    whatsappNumber: z.string().trim().min(6).max(24).optional(),
  })
  .strict();
export type CompleteOnboardingInput = z.infer<typeof CompleteOnboardingSchema>;
