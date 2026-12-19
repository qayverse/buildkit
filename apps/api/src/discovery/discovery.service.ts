import {
  assertTemplateAvailable,
  unavailableTemplates,
} from "./template-publication";
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { onboardingConfig } from "./studio-onboarding-config";
import { computeConfigChecksum } from "../widgets/widgets.service";
import type { Prisma } from "@prisma/client";
import {
  type CompleteOnboardingInput,
  type CompleteOnboardingResponseDto,
  type CreateDiscoverySessionInput,
  type DiscoverySessionDto,
  type RecommendTemplatesInput,
  type TemplateGoal,
  type TemplateRecommendationDto,
  type UpdateDiscoverySessionInput,
} from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";
import {
  ADAPTIVE_GRAPH_VERSION,
  evaluateAdaptiveGraph,
} from "./adaptive-graph";
import { recommendTemplates } from "./recommendation-engine";
import { findSystemTemplate } from "./template-catalogue";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asGoal(value: unknown): TemplateGoal | undefined {
  if (
    value === "quote" ||
    value === "estimate" ||
    value === "recommend" ||
    value === "eligibility"
  ) {
    return value;
  }
  return undefined;
}

function asPricingModel(
  value: unknown,
): "per_unit" | "tiered" | "package" | undefined {
  if (value === "per_unit" || value === "tiered" || value === "package") {
    return value;
  }
  return undefined;
}

@Injectable()
export class DiscoveryService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  private async getProfileFacts(workspaceId: string) {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { workspaceId },
    });
    if (!profile) {
      throw new NotFoundException({
        code: "BUSINESS_PROFILE_NOT_FOUND",
        message: "Business profile not found",
      });
    }
    return {
      row: profile,
      facts: {
        industryId: profile.industryId,
        countryCode: profile.countryCode,
        profile: toRecord(profile.profile),
      },
    };
  }

  private async hydrateSession(
    row: {
      id: string;
      workspaceId: string;
      status: "in_progress" | "completed" | "abandoned";
      industryId: string | null;
      graphVersion: string;
      answers: unknown;
      recommendedTemplateId: string | null;
      rateCardUploadRequested: boolean;
      completedWidgetId: string | null;
      revision: number;
      expiresAt: Date;
      updatedAt: Date;
    },
    profileFacts: {
      industryId: string | null;
      countryCode: string | null;
      profile: Record<string, unknown>;
    },
  ): Promise<DiscoverySessionDto> {
    const answers = toRecord(row.answers);
    const graph = evaluateAdaptiveGraph({
      industryId: row.industryId,
      answers,
      profileFacts,
    });
    const recommendations = await this.recommend({
      industryId:
        row.industryId ??
        (typeof answers.industryId === "string" ? answers.industryId : null) ??
        profileFacts.industryId,
      goal: asGoal(answers.goal),
      pricingModel: asPricingModel(answers.pricingModel),
      hasRateCard:
        typeof answers.hasRateCard === "boolean"
          ? answers.hasRateCard
          : row.rateCardUploadRequested,
    });

    return {
      id: row.id,
      workspaceId: row.workspaceId,
      status: row.status,
      industryId: row.industryId,
      graphVersion: row.graphVersion,
      answers,
      recommendedTemplateId: recommendations.some(
        (t) => t.templateId === row.recommendedTemplateId,
      )
        ? row.recommendedTemplateId
        : (recommendations[0]?.templateId ?? null),
      rateCardUploadRequested: row.rateCardUploadRequested,
      completedWidgetId: row.completedWidgetId,
      revision: row.revision,
      expiresAt: row.expiresAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      graph,
      recommendations,
    };
  }

  async listSessions(tenant: TenantContext): Promise<DiscoverySessionDto[]> {
    const { facts } = await this.getProfileFacts(tenant.workspaceId);
    const rows = await this.prisma.discoverySession.findMany({
      where: { workspaceId: tenant.workspaceId },
      orderBy: [{ updatedAt: "desc" }],
      take: 20,
    });
    return Promise.all(rows.map((row) => this.hydrateSession(row, facts)));
  }

  async createSession(
    tenant: TenantContext,
    input: CreateDiscoverySessionInput,
  ): Promise<DiscoverySessionDto> {
    const { facts } = await this.getProfileFacts(tenant.workspaceId);
    const industryId = input.industryId ?? facts.industryId ?? null;
    const recommendations = await this.recommend({
      industryId,
      goal: asGoal(input.answers.goal),
      pricingModel: asPricingModel(input.answers.pricingModel),
      hasRateCard:
        typeof input.answers.hasRateCard === "boolean"
          ? input.answers.hasRateCard
          : input.rateCardUploadRequested,
    });

    const created = await this.prisma.discoverySession.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        createdByUserId: tenant.userId,
        status: "in_progress",
        industryId,
        graphVersion: ADAPTIVE_GRAPH_VERSION,
        answers: input.answers as Prisma.InputJsonValue,
        recommendedTemplateId: recommendations[0]?.templateId ?? null,
        rateCardUploadRequested:
          input.rateCardUploadRequested || input.answers.hasRateCard === true,
        completedWidgetId: null,
        revision: 1,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });

    return this.hydrateSession(created, facts);
  }

  async getSession(
    tenant: TenantContext,
    sessionId: string,
  ): Promise<DiscoverySessionDto> {
    const { facts } = await this.getProfileFacts(tenant.workspaceId);
    const row = await this.prisma.discoverySession.findFirst({
      where: { id: sessionId, workspaceId: tenant.workspaceId },
    });
    if (!row) {
      throw new NotFoundException({
        code: "DISCOVERY_SESSION_NOT_FOUND",
        message: "Discovery session not found",
      });
    }
    if (row.status === "in_progress" && row.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "DISCOVERY_SESSION_EXPIRED",
        message: "Discovery session has expired",
      });
    }
    return this.hydrateSession(row, facts);
  }

  async updateSession(
    tenant: TenantContext,
    sessionId: string,
    input: UpdateDiscoverySessionInput,
    ifMatchHeader: string | undefined,
  ): Promise<DiscoverySessionDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const { facts } = await this.getProfileFacts(tenant.workspaceId);
    const existing = await this.prisma.discoverySession.findFirst({
      where: { id: sessionId, workspaceId: tenant.workspaceId },
    });

    if (!existing) {
      throw new NotFoundException({
        code: "DISCOVERY_SESSION_NOT_FOUND",
        message: "Discovery session not found",
      });
    }
    if (existing.status === "completed") {
      throw new ConflictException({
        code: "SESSION_ALREADY_COMPLETED",
        message: "Completed discovery sessions cannot be modified",
      });
    }
    if (existing.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "DISCOVERY_SESSION_EXPIRED",
        message: "Discovery session has expired",
      });
    }
    if (
      input.recommendedTemplateId &&
      !findSystemTemplate(input.recommendedTemplateId)
    ) {
      throw new BadRequestException({
        code: "UNKNOWN_TEMPLATE",
        message: "Template was not found in the system catalogue",
      });
    }

    const mergedAnswers = {
      ...toRecord(existing.answers),
      ...input.answers,
    };
    const nextIndustry =
      input.industryId !== undefined
        ? input.industryId
        : typeof mergedAnswers.industryId === "string"
          ? mergedAnswers.industryId
          : existing.industryId;

    const recommendations = await this.recommend({
      industryId: nextIndustry ?? facts.industryId,
      goal: asGoal(mergedAnswers.goal),
      pricingModel: asPricingModel(mergedAnswers.pricingModel),
      hasRateCard:
        typeof mergedAnswers.hasRateCard === "boolean"
          ? mergedAnswers.hasRateCard
          : (input.rateCardUploadRequested ?? existing.rateCardUploadRequested),
    });

    const nextRateCard =
      input.rateCardUploadRequested ??
      (mergedAnswers.hasRateCard === true || existing.rateCardUploadRequested);

    const result = await this.prisma.discoverySession.updateMany({
      where: {
        id: sessionId,
        workspaceId: tenant.workspaceId,
        revision: expectedRevision,
      },
      data: {
        status: input.status ?? existing.status,
        industryId: nextIndustry,
        answers: mergedAnswers as Prisma.InputJsonValue,
        recommendedTemplateId:
          input.recommendedTemplateId !== undefined
            ? input.recommendedTemplateId
            : (recommendations[0]?.templateId ??
              existing.recommendedTemplateId),
        rateCardUploadRequested: nextRateCard,
        revision: { increment: 1 },
      },
    });

    if (result.count === 0) {
      throw new ConflictException({
        code: "REVISION_CONFLICT",
        message: "Discovery session was modified concurrently",
      });
    }

    const updated = await this.prisma.discoverySession.findFirst({
      where: { id: sessionId, workspaceId: tenant.workspaceId },
    });
    if (!updated) {
      throw new NotFoundException({
        code: "DISCOVERY_SESSION_NOT_FOUND",
        message: "Discovery session not found",
      });
    }
    return this.hydrateSession(updated, facts);
  }

  async recommend(
    input: RecommendTemplatesInput,
  ): Promise<TemplateRecommendationDto[]> {
    const disabled = await unavailableTemplates(this.prisma);
    return recommendTemplates(input).filter((t) => !disabled.has(t.templateId));
  }

  async completeOnboarding(
    tenant: TenantContext,
    sessionId: string,
    input: CompleteOnboardingInput,
    ifMatchHeader: string | undefined,
  ): Promise<CompleteOnboardingResponseDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    await assertTemplateAvailable(this.prisma, input.templateId);
    const template = findSystemTemplate(input.templateId);
    if (!template) {
      throw new BadRequestException({
        code: "UNKNOWN_TEMPLATE",
        message: "Selected template does not exist",
      });
    }

    const { row: currentProfile } = await this.getProfileFacts(
      tenant.workspaceId,
    );
    const existingSession = await this.prisma.discoverySession.findFirst({
      where: { id: sessionId, workspaceId: tenant.workspaceId },
    });
    if (!existingSession) {
      throw new NotFoundException({
        code: "DISCOVERY_SESSION_NOT_FOUND",
        message: "Discovery session not found",
      });
    }
    if (existingSession.status === "completed") {
      throw new ConflictException({
        code: "SESSION_ALREADY_COMPLETED",
        message: "Discovery session is already completed",
      });
    }
    if (existingSession.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "DISCOVERY_SESSION_EXPIRED",
        message: "Discovery session has expired",
      });
    }

    const existingSlug = await this.prisma.widget.findFirst({
      where: { workspaceId: tenant.workspaceId, slug: input.widgetSlug },
    });
    if (existingSlug) {
      throw new ConflictException({
        code: "WIDGET_SLUG_TAKEN",
        message: "A widget with this slug already exists in the workspace",
      });
    }

    const widgetId = randomUUID();
    const sessionAnswers = toRecord(existingSession.answers);
    const nextIndustry =
      input.industryId !== undefined
        ? input.industryId
        : (existingSession.industryId ?? currentProfile.industryId);
    const nextCurrency = input.currency ?? template.defaultCurrency;
    const nextProfileJson: Record<string, unknown> = {
      ...toRecord(currentProfile.profile),
      currency: nextCurrency,
      ...(input.whatsappNumber ? { whatsappNumber: input.whatsappNumber } : {}),
    };

    const canonicalConfig = onboardingConfig(
      template.id,
      template.defaultConfig,
      sessionAnswers,
      nextCurrency,
      input.widgetName,
      input.whatsappNumber,
    );
    const widgetConfig: Record<string, unknown> = {
      ...canonicalConfig,
      onboardingAnswers: sessionAnswers,
      ...(input.whatsappNumber ? { whatsappNumber: input.whatsappNumber } : {}),
    };

    await this.prisma.$transaction(async (tx) => {
      const profileUpdate = await tx.businessProfile.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          revision: currentProfile.revision,
        },
        data: {
          legalName: input.legalName ?? currentProfile.legalName,
          industryId: nextIndustry,
          countryCode:
            input.countryCode !== undefined
              ? input.countryCode
              : currentProfile.countryCode,
          timezone: input.timezone ?? currentProfile.timezone,
          profile: nextProfileJson as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });
      if (profileUpdate.count === 0) {
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Business profile was modified concurrently",
        });
      }

      await tx.widget.create({
        data: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          createdByUserId: tenant.userId,
          name: input.widgetName,
          slug: input.widgetSlug,
          templateId: template.id,
          templateVersion: template.version,
          status: "draft",
          config: widgetConfig as Prisma.InputJsonValue,
          revision: 1,
        },
      });

      await tx.widgetVersion.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          widgetId,
          versionNumber: 1,
          status: "draft",
          createdByUserId: tenant.userId,
          checksum: computeConfigChecksum(canonicalConfig),
          config: canonicalConfig as Prisma.InputJsonValue,
        },
      });

      const sessionUpdate = await tx.discoverySession.updateMany({
        where: {
          id: sessionId,
          workspaceId: tenant.workspaceId,
          revision: expectedRevision,
        },
        data: {
          status: "completed",
          recommendedTemplateId: template.id,
          completedWidgetId: widgetId,
          revision: { increment: 1 },
        },
      });
      if (sessionUpdate.count === 0) {
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Discovery session was modified concurrently",
        });
      }

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "onboarding.completed",
          entityType: "widget",
          entityId: widgetId,
          summary: `Created draft "${input.widgetName}" from ${template.title}`,
          metadata: { templateId: template.id, slug: input.widgetSlug },
        },
      });
    });

    const [updatedProfile, updatedSession, createdWidget] = await Promise.all([
      this.prisma.businessProfile.findUnique({
        where: { workspaceId: tenant.workspaceId },
      }),
      this.prisma.discoverySession.findFirst({
        where: { id: sessionId, workspaceId: tenant.workspaceId },
      }),
      this.prisma.widget.findFirst({
        where: { id: widgetId, workspaceId: tenant.workspaceId },
      }),
    ]);

    if (!updatedProfile || !updatedSession || !createdWidget) {
      throw new NotFoundException({
        code: "ONBOARDING_RESULT_NOT_FOUND",
        message: "Completed onboarding records could not be loaded",
      });
    }

    return {
      session: await this.hydrateSession(updatedSession, {
        industryId: updatedProfile.industryId,
        countryCode: updatedProfile.countryCode,
        profile: toRecord(updatedProfile.profile),
      }),
      profile: {
        id: updatedProfile.id,
        legalName: updatedProfile.legalName,
        industryId: updatedProfile.industryId,
        countryCode: updatedProfile.countryCode,
        timezone: updatedProfile.timezone,
        profile: toRecord(updatedProfile.profile),
        revision: updatedProfile.revision,
        updatedAt: updatedProfile.updatedAt.toISOString(),
      },
      widget: {
        id: createdWidget.id,
        workspaceId: createdWidget.workspaceId,
        name: createdWidget.name,
        slug: createdWidget.slug,
        templateId: createdWidget.templateId,
        templateVersion: createdWidget.templateVersion,
        status: createdWidget.status,
        config: toRecord(createdWidget.config),
        revision: createdWidget.revision,
        updatedAt: createdWidget.updatedAt.toISOString(),
      },
    };
  }
}
