import { AnalyticsContext } from "./widget-analytics";
import { z } from "zod";

export const WorkspaceStatusSchema = z.enum([
  "active",
  "suspended",
  "deleting",
]);
export type WorkspaceStatus = z.infer<typeof WorkspaceStatusSchema>;

export const MembershipRoleSchema = z.enum([
  "owner",
  "admin",
  "editor",
  "analyst",
]);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const MembershipStatusSchema = z.enum(["active", "disabled"]);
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
  status: "ok";
  service: "api";
  timestamp: string;
}

export const UuidSchema = z.string().uuid();

export const SlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(63)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase alphanumeric with hyphens",
  );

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
      .regex(/^[A-Z]{2}$/, "countryCode must be ISO 3166-1 alpha-2")
      .nullable()
      .optional(),
    timezone: z.string().trim().min(1).max(64).default("UTC"),
    profile: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export type UpdateBusinessProfileInput = z.infer<
  typeof UpdateBusinessProfileSchema
>;

export const PaginationQuerySchema = z
  .object({
    cursor: z.string().trim().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export type PaginationQueryInput = z.infer<typeof PaginationQuerySchema>;

export const DiscoverySessionStatusSchema = z.enum([
  "in_progress",
  "completed",
  "abandoned",
]);
export type DiscoverySessionStatus = z.infer<
  typeof DiscoverySessionStatusSchema
>;

export const WidgetStatusSchema = z.enum(["draft", "published", "archived"]);
export type WidgetStatus = z.infer<typeof WidgetStatusSchema>;

export const TemplateGoalSchema = z.enum([
  "quote",
  "estimate",
  "recommend",
  "eligibility",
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
  type: "select" | "boolean" | "text" | "number";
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
    recommendedTemplateId: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .nullable()
      .optional(),
    rateCardUploadRequested: z.boolean().optional(),
    status: z.enum(["in_progress", "abandoned"]).optional(),
  })
  .strict();
export type UpdateDiscoverySessionInput = z.infer<
  typeof UpdateDiscoverySessionSchema
>;

export const RecommendTemplatesSchema = z
  .object({
    industryId: z.string().trim().min(1).max(80).nullable().optional(),
    goal: TemplateGoalSchema.optional(),
    pricingModel: z.enum(["per_unit", "tiered", "package"]).optional(),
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
      .regex(/^[A-Z]{2}$/, "countryCode must be ISO 3166-1 alpha-2")
      .nullable()
      .optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    whatsappNumber: z.string().trim().min(6).max(24).optional(),
  })
  .strict();
export type CompleteOnboardingInput = z.infer<typeof CompleteOnboardingSchema>;

export const PlanTierSchema = z.enum([
  "free",
  "creator",
  "business",
  "agency",
  "white_label",
]);
export type PlanTier = z.infer<typeof PlanTierSchema>;

export const AnalyticsEventTypeSchema = z.enum([
  "view",
  "start",
  "calculate",
  "submit",
]);
export type AnalyticsEventType = z.infer<typeof AnalyticsEventTypeSchema>;

export const OverviewQuerySchema = z
  .object({
    days: z.coerce.number().int().min(1).max(365).default(30),
  })
  .strict();
export type OverviewQueryInput = z.infer<typeof OverviewQuerySchema>;

export const ActivityQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().trim().min(1).max(256).optional(),
  })
  .strict();
export type ActivityQueryInput = z.infer<typeof ActivityQuerySchema>;

export const SearchQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(120),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();
export type SearchQueryInput = z.infer<typeof SearchQuerySchema>;

export interface OverviewMetricDto {
  current: number;
  previous: number;
  changePercent: number | null;
}

export interface RecentToolSummaryDto {
  id: string;
  name: string;
  slug: string;
  templateId: string;
  status: WidgetStatus;
  views: number;
  leads: number;
  updatedAt: string;
}

export interface ChecklistStepDto {
  id: "business_profile" | "choose_template" | "save_draft" | "publish_widget";
  label: string;
  completed: boolean;
}

export interface GettingStartedProgressDto {
  completedCount: number;
  totalCount: number;
  steps: ChecklistStepDto[];
}

export interface WorkspaceOverviewDto {
  periodDays: number;
  counts: {
    totalWidgets: number;
    draftWidgets: number;
    publishedWidgets: number;
    archivedWidgets: number;
    activeDiscoverySessions: number;
  };
  metrics: {
    views: OverviewMetricDto;
    leads: OverviewMetricDto;
    conversionRate: {
      currentPercent: number | null;
      previousPercent: number | null;
    };
  };
  recentTools: RecentToolSummaryDto[];
  gettingStarted: GettingStartedProgressDto;
}

export interface WorkspaceActivityItemDto {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface UsageQuotaDto {
  used: number;
  limit: number | null;
  remaining: number | null;
}

export interface WorkspaceUsageSummaryDto {
  demo?: boolean;
  brandingRemoval?: boolean;
  planTier: PlanTier;
  published: UsageQuotaDto;
  widgets: UsageQuotaDto;
  aiCredits: UsageQuotaDto;
  submissions: UsageQuotaDto;
}

export interface WorkspaceSearchResultDto {
  query: string;
  tools: {
    id: string;
    name: string;
    slug: string;
    status: WidgetStatus;
    templateId: string;
  }[];
  templates: TemplateSummaryDto[];
  leads: {
    id: string;
    widgetId: string;
    name: string;
    contact: string;
    status: string;
    createdAt: string;
  }[];
}

export interface WidgetVersionDto {
  id: string;
  widgetId: string;
  versionNumber: number;
  status: string;
  checksum: string;
  config: Record<string, unknown>;
  createdByUserId: string;
  createdAt: string;
}

export interface WidgetDetailDto extends WidgetDraftDto {
  publishedVersionId?: string | null;
  allowedEmbedOrigins?: string[];
  distribution?: DistributionConfigDto | null;
  deletedAt: string | null;
  versions: WidgetVersionDto[];
}

export interface TemplateDetailDto extends TemplateSummaryDto {
  pricingModels: ("per_unit" | "tiered" | "package")[];
  defaultConfig: Record<string, unknown>;
}

export const ListWidgetsQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(120).optional(),
    status: WidgetStatusSchema.optional(),
    sort: z
      .enum(["updated_desc", "updated_asc", "name_asc"])
      .default("updated_desc"),
    includeDeleted: z.coerce.boolean().default(false),
    cursor: z.string().trim().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();
export type ListWidgetsQueryInput = z.infer<typeof ListWidgetsQuerySchema>;

export const CreateWidgetSchema = z
  .object({
    templateVersion: z.string().trim().min(1).max(40).optional(),
    source: z.enum(["template", "prompt", "blank"]).default("template"),
    name: z.string().trim().min(1).max(120),
    slug: SlugSchema,
    templateId: z.string().trim().min(1).max(80).optional(),
    config: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type CreateWidgetInput = z.infer<typeof CreateWidgetSchema>;

export const RenameWidgetSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();
export type RenameWidgetInput = z.infer<typeof RenameWidgetSchema>;

export const DuplicateWidgetSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    slug: SlugSchema.optional(),
  })
  .strict();
export type DuplicateWidgetInput = z.infer<typeof DuplicateWidgetSchema>;

export const SimulateWidgetSchema = z
  .object({
    acceptedAddonIds: z.array(z.string().max(64)).max(50).optional(),
    inputs: z.record(z.string(), z.unknown()).default({}),
    configOverride: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type SimulateWidgetInput = z.infer<typeof SimulateWidgetSchema>;

export interface SampleSimulationDto {
  isSample: true;
  sideEffectsRecorded: false;
  currency: string;
  subtotal: number;
  total: number;
  rangeMin: number | null;
  rangeMax: number | null;
  breakdown: { label: string; amount: number }[];
  validationErrors: { fieldId: string; message: string }[];
  visibleFieldIds: string[];
  visibleSectionIds: string[];
  derivedValues: Record<string, number | string | boolean>;
  decisions: {
    id: string;
    outcomeType: "recommend" | "eligible" | "ineligible" | "addon";
    label: string;
    explanation: string;
    priceDelta: number;
  }[];
}

export interface ValidateRulesResponseDto {
  valid: boolean;
  errors: { code: string; message: string }[];
}

export const RateItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(160),
    unit: z.string().trim().min(1).max(40).default("unit"),
    rate: z.number().nonnegative(),
    minQty: z.number().nonnegative().optional(),
    maxQty: z.number().positive().optional(),
    confidence: z.enum(["high", "medium", "low"]).default("high"),
    sourceRef: z.string().trim().max(120).optional(),
  })
  .strict();
export type RateItemDto = z.infer<typeof RateItemSchema>;

export const GenerateDraftSchema = z
  .object({
    prompt: z.string().trim().min(5).max(2000),
    industryId: z.string().trim().min(1).max(80).optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .default("USD"),
    answers: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
export type GenerateDraftInput = z.infer<typeof GenerateDraftSchema>;

export interface GenerateDraftResponseDto {
  example?: { answers: string[]; result: string } | null;
  clarificationQuestions: AdaptiveQuestionDto[];
  recommendedTitle: string;
  recommendedSlug: string;
  draftConfig: Record<string, unknown>;
  creditsUsed: number;
  remainingCredits: number | null;
}

export const ProposeEditSchema = z
  .object({
    widgetId: UuidSchema,
    instruction: z.string().trim().min(3).max(1000),
    answers: z
      .record(z.string().max(64), z.string().max(400))
      .refine((v) => Object.keys(v).length <= 16)
      .optional(),
  })
  .strict();
export type ProposeEditInput = z.infer<typeof ProposeEditSchema>;

export interface ProposeEditResponseDto {
  example?: { answers: string[]; result: string } | null;
  clarificationQuestions?: AdaptiveQuestionDto[];
  widgetId: string;
  sourceRevision: number;
  requiresReview: true;
  autoPublished: false;
  diffSummary: string[];
  proposedConfig: Record<string, unknown>;
  creditsUsed: number;
  remainingCredits: number | null;
}

export const RequestUploadUrlSchema = z
  .object({
    filename: z.string().trim().min(1).max(200),
    mimeType: z.enum([
      "text/csv",
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ]),
    sizeBytes: z
      .number()
      .int()
      .min(1)
      .max(10 * 1024 * 1024),
    rateCardId: UuidSchema.optional(),
    rateCardName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type RequestUploadUrlInput = z.infer<typeof RequestUploadUrlSchema>;

export interface UploadUrlResponseDto {
  jobId: string;
  rateCardId: string;
  uploadUrl: string;
  storageKey: string;
  maxSizeBytes: number;
  expiresAt: string;
}

export const ProcessDocumentSchema = z
  .object({
    contentBase64: z
      .string()
      .max(15 * 1024 * 1024)
      .optional(),
    csvText: z
      .string()
      .max(2 * 1024 * 1024)
      .optional(),
    rows: z.array(RateItemSchema).max(500).optional(),
  })
  .strict();
export type ProcessDocumentInput = z.infer<typeof ProcessDocumentSchema>;

export interface RateCardVersionDto {
  id: string;
  rateCardId: string;
  versionNumber: number;
  status: string;
  sourceFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  extractedRates: RateItemDto[];
  confidenceFlags: {
    itemId: string;
    level: "medium" | "low";
    reason: string;
  }[];
  confirmedByUserId: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface RateCardDto {
  id: string;
  workspaceId: string;
  name: string;
  sourceType: string;
  currentVersion: number;
  updatedAt: string;
  versions?: RateCardVersionDto[];
}

export interface DocumentJobDto {
  id: string;
  workspaceId: string;
  rateCardId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  errorMessage: string | null;
  extractedVersion: RateCardVersionDto | null;
  updatedAt: string;
}

export interface RateCardDiffDto {
  fromVersion: number;
  toVersion: number;
  neverAltersLivePrices: true;
  added: RateItemDto[];
  removed: RateItemDto[];
  changed: {
    id: string;
    label: string;
    oldRate: number;
    newRate: number;
    deltaPercent: number | null;
  }[];
  affectedWidgetIds: string[];
}

export const ConfirmExtractedRatesSchema = z
  .object({
    rates: z.array(RateItemSchema).min(1).max(500),
    widgetId: UuidSchema.optional(),
    widgetRevision: z.number().int().positive().optional(),
  })
  .strict()
  .refine((value) => !value.widgetId || value.widgetRevision !== undefined, {
    message: "The selected tool revision is required",
    path: ["widgetRevision"],
  })
  .refine(
    (value) =>
      new Set(value.rates.map((rate) => rate.id)).size === value.rates.length,
    { message: "Rate IDs must be unique", path: ["rates"] },
  );
export type ConfirmExtractedRatesInput = z.infer<
  typeof ConfirmExtractedRatesSchema
>;

export interface ConfirmRatesResponseDto {
  version: RateCardVersionDto;
  diff: RateCardDiffDto | null;
  reviewedDraftWidget: WidgetDetailDto | null;
}

export const PublishWidgetSchema = z
  .object({
    versionId: UuidSchema,
    allowedEmbedOrigins: z
      .array(
        z
          .string()
          .url()
          .max(200)
          .refine((value) => {
            try {
              const url = new URL(value);
              return (
                url.origin === value &&
                (url.protocol === "https:" ||
                  (url.protocol === "http:" &&
                    ["127.0.0.1", "localhost"].includes(url.hostname)))
              );
            } catch {
              return false;
            }
          }, "Use an exact HTTPS origin without a path"),
      )
      .max(20)
      .optional(),
  })
  .strict();
export type PublishWidgetInput = z.infer<typeof PublishWidgetSchema>;

export const RollbackWidgetSchema = z
  .object({
    targetVersionId: UuidSchema,
  })
  .strict();
export type RollbackWidgetInput = z.infer<typeof RollbackWidgetSchema>;

export const CreatePreviewTokenSchema = z
  .object({
    versionId: UuidSchema,
    expiresInHours: z.coerce.number().int().min(1).max(720).default(72),
  })
  .strict();
export type CreatePreviewTokenInput = z.infer<typeof CreatePreviewTokenSchema>;

export const CreateClientApprovalSchema = z
  .object({
    versionId: UuidSchema,
    invitedEmail: z.string().trim().email().max(254),
    termsVersion: z.string().trim().min(1).max(40).default("2026-12-v1"),
    expiresInHours: z.coerce.number().int().min(1).max(720).default(168),
  })
  .strict();
export type CreateClientApprovalInput = z.infer<
  typeof CreateClientApprovalSchema
>;

export const SubmitClientApprovalSchema = z
  .object({
    email: z.string().trim().email().max(254),
    decision: z.enum(["approved", "declined"]),
    termsAccepted: z.literal(true),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
export type SubmitClientApprovalInput = z.infer<
  typeof SubmitClientApprovalSchema
>;

export interface DistributionConfigDto {
  widgetId: string;
  slug: string;
  publishedVersionId: string;
  versionNumber: number;
  versionChecksum: string;
  publicUrl: string;
  qrDestinationUrl: string;
  embedScript: string;
  iframeCode: string;
  allowedEmbedOrigins: string[];
}

export interface PublicWidgetProjectionDto {
  slug: string;
  name: string;
  versionNumber: number;
  versionChecksum: string;
  isPreview: boolean;
  config: Record<string, unknown>;
}

export interface PreviewTokenCreatedDto {
  id: string;
  widgetId: string;
  versionId: string;
  token: string;
  previewUrl: string;
  expiresAt: string;
}

export interface ClientApprovalPublicDto {
  id: string;
  widgetName: string;
  versionNumber: number;
  versionChecksum: string;
  invitedEmail: string;
  status: string;
  termsVersion: string;
  canPublish: false;
  acceptedByEmail: string | null;
  acceptedAt: string | null;
  expiresAt: string;
  config: Record<string, unknown>;
}

export interface ClientApprovalCreatedDto extends ClientApprovalPublicDto {
  token: string;
  approvalUrl: string;
}

export const WidgetLocaleSchema = z.enum(["en", "ur", "es", "nl", "ar"]);
export type WidgetLocale = z.infer<typeof WidgetLocaleSchema>;

export interface LocaleContractDto {
  locale: WidgetLocale;
  bcp47: string;
  direction: "ltr" | "rtl";
  fallback: "en";
  messages: {
    estimateTitle: string;
    totalLabel: string;
    subtotalLabel: string;
    requiredError: string;
    stalePriceWarning: string;
    receiptConfirmed: string;
    whatsappCta: string;
    addonRecommendedLabel: string;
    addonDeclinedLabel: string;
  };
}

export const PublicEvaluateSchema = z
  .object({
    recordAnalytics: z.boolean().default(true),
    firstEstimateAttempt: z.boolean().optional(),
    context: AnalyticsContext.optional(),
    inputs: z.record(z.string(), z.unknown()).default({}),
    versionChecksum: z.string().trim().min(1).max(128).optional(),
    locale: WidgetLocaleSchema.optional(),
    acceptedAddonIds: z
      .array(z.string().trim().min(1).max(64))
      .max(20)
      .default([]),
    declinedAddonIds: z
      .array(z.string().trim().min(1).max(64))
      .max(20)
      .default([]),
  })
  .strict();
export type PublicEvaluateInput = z.infer<typeof PublicEvaluateSchema>;

export interface AddonOfferDto {
  id: string;
  label: string;
  explanation: string;
  priceDelta: number;
  accepted: boolean;
  declined: boolean;
}

export interface PublicEvaluationResponseDto {
  whatsappUrl?: string | null;
  sampleKW?: number;
  slug: string;
  versionNumber: number;
  versionChecksum: string;
  localeContract: LocaleContractDto;
  currency: string;
  subtotal: number;
  total: number;
  rangeMin: number | null;
  rangeMax: number | null;
  breakdown: { label: string; amount: number }[];
  validationErrors: { fieldId: string; message: string }[];
  visibleFieldIds: string[];
  visibleSectionIds: string[];
  decisions: {
    id: string;
    outcomeType: "recommend" | "eligible" | "ineligible" | "addon";
    label: string;
    explanation: string;
    priceDelta: number;
  }[];
  addonOffers: AddonOfferDto[];
}

export const PublicSubmissionSchema = z
  .object({
    context: AnalyticsContext.optional(),
    name: z.string().trim().min(1).max(120),
    contact: z.string().trim().min(3).max(160),
    inputs: z.record(z.string(), z.unknown()).default({}),
    versionChecksum: z.string().trim().min(1).max(128),
    locale: WidgetLocaleSchema.optional(),
    acceptedAddonIds: z
      .array(z.string().trim().min(1).max(64))
      .max(20)
      .default([]),
    declinedAddonIds: z
      .array(z.string().trim().min(1).max(64))
      .max(20)
      .default([]),
    termsAccepted: z.literal(true),
    consentVersion: z.string().trim().min(1).max(40).default("2026-12-v1"),
    notes: z.string().trim().max(500).optional(),
    honeypot: z.string().max(200).optional(),
  })
  .strict();
export type PublicSubmissionInput = z.infer<typeof PublicSubmissionSchema>;

export interface CustomerReceiptDto {
  outcome?: string | null;
  submissionId: string;
  receiptCode: string;
  idempotentReplay: boolean;
  widgetSlug: string;
  versionNumber: number;
  versionChecksum: string;
  currency: string;
  total: number;
  breakdown: { label: string; amount: number }[];
  acceptedAddonIds: string[];
  declinedAddonIds: string[];
  consentVersion: string;
  consentedAt: string;
  localeContract: LocaleContractDto;
  whatsappUrl: string | null;
}
