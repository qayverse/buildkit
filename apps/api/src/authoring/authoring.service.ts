import {
  customerConfig,
  WidgetLeadCaptureSchema,
} from "../widgets/universal-widget.schema";
import { proposalExample } from "./proposal-example";
import { aiMetering } from "./ai-metering";
import { EntitlementsService } from "../billing/entitlements.service";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  type ConfirmExtractedRatesInput,
  type ConfirmRatesResponseDto,
  type DocumentJobDto,
  type GenerateDraftInput,
  type GenerateDraftResponseDto,
  type ProcessDocumentInput,
  type ProposeEditInput,
  type ProposeEditResponseDto,
  type RateCardDiffDto,
  type RateCardDto,
  type RateCardVersionDto,
  type RateItemDto,
  type RequestUploadUrlInput,
  type UploadUrlResponseDto,
} from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";
import { WidgetsService } from "../widgets/widgets.service";
import { PrivateUploadStore } from "./private-upload.store";
import { extractBinaryDocument } from "./binary-extraction";
import { AiProviderAdapter } from "./ai-provider.adapter";
import {
  parseCsvRateCard,
  validateUploadMetadata,
  verifyMagicBytes,
} from "./document-parser";
import { computeRateCardDiff } from "./rate-card-diff";
import { bindReviewedRates } from "./rate-binding";
import { computeConfigChecksum } from "../widgets/widgets.service";

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function toRateItems(value: unknown): RateItemDto[] {
  return Array.isArray(value) ? (value as RateItemDto[]) : [];
}

function toConfidenceFlags(
  value: unknown,
): { itemId: string; level: "medium" | "low"; reason: string }[] {
  return Array.isArray(value)
    ? (value as { itemId: string; level: "medium" | "low"; reason: string }[])
    : [];
}

@Injectable()
export class AuthoringService {
  constructor(
    @Inject(EntitlementsService)
    private readonly entitlements: EntitlementsService,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(AiProviderAdapter)
    private readonly aiAdapter: AiProviderAdapter,
    @Inject(WidgetsService)
    private readonly widgetsService: WidgetsService,
    @Inject(PrivateUploadStore) private readonly uploads: PrivateUploadStore,
  ) {}

  private async reserveAiCredit(tenant: TenantContext, action: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const workspace = await tx.workspace.findUnique({
        where: { id: tenant.workspaceId },
      });
      if (!workspace) throw new NotFoundException("Workspace not found");
      const limit = (await this.entitlements.read(tenant.workspaceId)).limits
        .aiCredits;
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const completed = await tx.aiUsageEvent.aggregate({
        where: {
          workspaceId: tenant.workspaceId,
          status: "succeeded",
          createdAt: { gte: monthStart },
        },
        _sum: { creditsUsed: true },
      });
      const reserved = await tx.aiUsageEvent.aggregate({
        where: {
          workspaceId: tenant.workspaceId,
          status: "reserved",
          createdAt: { gte: new Date(Date.now() - 120000) },
        },
        _sum: { creditsUsed: true },
      });
      const used =
        (completed._sum.creditsUsed ?? 0) + (reserved._sum.creditsUsed ?? 0);
      if (limit !== null && used >= limit)
        throw new HttpException(
          {
            code: "AI_CREDITS_EXHAUSTED",
            message: "Workspace AI credit limit reached for this period",
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      const id = randomUUID();
      await tx.aiUsageEvent.create({
        data: {
          id,
          workspaceId: tenant.workspaceId,
          userId: tenant.userId,
          action,
          creditsUsed: 1,
          model: "pending",
          status: "reserved",
        },
      });
      return { id, limit, used };
    });
  }
  private async withAiCredit<
    T extends { model: string; inputTokens?: number; outputTokens?: number },
  >(tenant: TenantContext, action: string, operation: () => Promise<T>) {
    const reservation = await this.reserveAiCredit(tenant, action);
    try {
      const generated = await operation();
      await this.prisma.aiUsageEvent.updateMany({
        where: {
          id: reservation.id,
          workspaceId: tenant.workspaceId,
          status: "reserved",
        },
        data: {
          status: "succeeded",
          model: generated.model,
          ...aiMetering(generated),
        },
      });
      return { ...reservation, generated };
    } catch (error) {
      await this.prisma.aiUsageEvent.updateMany({
        where: {
          id: reservation.id,
          workspaceId: tenant.workspaceId,
          status: "reserved",
        },
        data: { status: "failed", creditsUsed: 0 },
      });
      throw error;
    }
  }

  private toVersionDto(row: {
    id: string;
    rateCardId: string;
    versionNumber: number;
    status: string;
    sourceFilename: string;
    mimeType: string;
    sizeBytes: number;
    checksum: string;
    extractedRates: unknown;
    confidenceFlags: unknown;
    confirmedByUserId: string | null;
    confirmedAt: Date | null;
    createdAt: Date;
  }): RateCardVersionDto {
    return {
      id: row.id,
      rateCardId: row.rateCardId,
      versionNumber: row.versionNumber,
      status: row.status,
      sourceFilename: row.sourceFilename,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      checksum: row.checksum,
      extractedRates: toRateItems(row.extractedRates),
      confidenceFlags: toConfidenceFlags(row.confidenceFlags),
      confirmedByUserId: row.confirmedByUserId,
      confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async generateDraft(
    tenant: TenantContext,
    input: GenerateDraftInput,
    signal?: AbortSignal,
  ): Promise<GenerateDraftResponseDto> {
    const creditsUsed = 1;
    const { limit, used, generated } = await this.withAiCredit(
      tenant,
      "generate_draft",
      () => this.aiAdapter.generateDraft(input, signal),
    );

    return {
      example: proposalExample(generated.draftConfig),
      clarificationQuestions: generated.clarificationQuestions,
      recommendedTitle: generated.recommendedTitle,
      recommendedSlug: generated.recommendedSlug,
      draftConfig: generated.draftConfig as unknown as Record<string, unknown>,
      creditsUsed,
      remainingCredits:
        limit === null ? null : Math.max(0, limit - (used + creditsUsed)),
    };
  }

  async proposeEdit(
    tenant: TenantContext,
    input: ProposeEditInput,
    signal?: AbortSignal,
  ): Promise<ProposeEditResponseDto> {
    const widget = await this.prisma.widget.findFirst({
      where: {
        id: input.widgetId,
        workspaceId: tenant.workspaceId,
        deletedAt: null,
      },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const current = customerConfig(toRecord(widget.config));
    const creditsUsed = 1;
    const {
      limit,
      used,
      generated: proposed,
    } = await this.withAiCredit(tenant, "propose_edit", () =>
      this.aiAdapter.proposeEdit(
        {
          currentConfig: { ...current, leadCapture: undefined },
          answers: input.answers,
          instruction: input.instruction,
        },
        signal,
      ),
    );

    const reviewed = {
      ...proposed.proposedConfig,
      leadCapture: current.leadCapture ?? WidgetLeadCaptureSchema.parse({}),
    };
    return {
      example: proposalExample(reviewed),
      clarificationQuestions: proposed.clarificationQuestions ?? [],
      widgetId: widget.id,
      sourceRevision: widget.revision,
      requiresReview: true,
      autoPublished: false,
      diffSummary: proposed.diffSummary,
      proposedConfig: reviewed,
      creditsUsed,
      remainingCredits:
        limit === null ? null : Math.max(0, limit - (used + creditsUsed)),
    };
  }

  async requestUploadUrl(
    tenant: TenantContext,
    input: RequestUploadUrlInput,
  ): Promise<UploadUrlResponseDto> {
    validateUploadMetadata(input.filename, input.mimeType);

    let rateCardId = input.rateCardId;
    const sourceType =
      input.mimeType === "text/csv"
        ? "csv"
        : input.mimeType === "application/pdf"
          ? "pdf"
          : "xlsx";

    if (rateCardId) {
      const existing = await this.prisma.rateCard.findFirst({
        where: { id: rateCardId, workspaceId: tenant.workspaceId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: "RATE_CARD_NOT_FOUND",
          message: "Rate card not found",
        });
      }
    } else {
      rateCardId = randomUUID();
      await this.prisma.rateCard.create({
        data: {
          id: rateCardId,
          workspaceId: tenant.workspaceId,
          name: input.rateCardName ?? input.filename.replace(/\.[^.]+$/, ""),
          sourceType,
          currentVersion: 0,
          createdByUserId: tenant.userId,
        },
      });
    }

    const jobId = randomUUID();
    const storageKey = `workspaces/${tenant.workspaceId}/rate-cards/${rateCardId}/${jobId}`;

    await this.prisma.documentUploadJob.create({
      data: {
        id: jobId,
        workspaceId: tenant.workspaceId,
        rateCardId,
        createdByUserId: tenant.userId,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey,
        status: "pending_upload",
        errorMessage: null,
        extractedVersionId: null,
      },
    });

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    return {
      jobId,
      rateCardId,
      uploadUrl: await this.uploads.uploadUrl(
        storageKey,
        tenant.workspaceId,
        jobId,
      ),
      storageKey,
      maxSizeBytes: 10 * 1024 * 1024,
      expiresAt,
    };
  }

  async uploadContent(
    tenant: TenantContext,
    jobId: string,
    bytes: Buffer,
  ): Promise<DocumentJobDto> {
    const job = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!job) throw new NotFoundException("Upload job not found");
    if (
      job.status !== "pending_upload" ||
      Date.now() - job.createdAt.getTime() > 15 * 60 * 1000
    )
      throw new ConflictException(
        "This upload is no longer accepting files. Start a new upload.",
      );
    if (bytes.length !== job.sizeBytes)
      throw new BadRequestException(
        "Uploaded size does not match the selected file",
      );
    verifyMagicBytes(job.mimeType, bytes);
    await this.uploads.put(job.storageKey, bytes);
    const current = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!current) {
      await this.uploads.removeLocal(job.storageKey);
      throw new NotFoundException("Upload job is no longer available");
    }
    return this.getDocumentJob(tenant, jobId);
  }
  async cancelDocumentJob(
    tenant: TenantContext,
    jobId: string,
  ): Promise<DocumentJobDto> {
    const job = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!job) throw new NotFoundException("Upload job not found");
    if (job.extractedVersionId)
      throw new ConflictException("This document has already been extracted");
    await this.prisma.documentUploadJob.updateMany({
      where: {
        id: jobId,
        workspaceId: tenant.workspaceId,
        extractedVersionId: null,
      },
      data: { status: "cancelled" },
    });
    await this.uploads.removeLocal(job.storageKey);
    return this.getDocumentJob(tenant, jobId);
  }

  async processDocumentJob(
    tenant: TenantContext,
    jobId: string,
    input: ProcessDocumentInput,
  ): Promise<DocumentJobDto> {
    const job = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!job) {
      throw new NotFoundException({
        code: "UPLOAD_JOB_NOT_FOUND",
        message: "Document upload job not found",
      });
    }

    if (job.extractedVersionId) return this.getDocumentJob(tenant, jobId);
    if (job.status === "cancelled")
      throw new ConflictException("This upload was cancelled");
    if (!input.contentBase64 && !input.csvText && !input.rows?.length) {
      const bytes = await this.uploads.read(job.storageKey);
      if (bytes.length !== job.sizeBytes)
        throw new BadRequestException(
          "Uploaded size does not match the selected file",
        );
      input = { contentBase64: bytes.toString("base64") };
    }
    let extractedRates: RateItemDto[] = [];
    let confidenceFlags: {
      itemId: string;
      level: "medium" | "low";
      reason: string;
    }[] = [];

    if (input.contentBase64) {
      const buf = Buffer.from(input.contentBase64, "base64");
      verifyMagicBytes(job.mimeType, buf);
      if (job.mimeType === "text/csv") {
        const parsed = parseCsvRateCard(buf.toString("utf8"));
        extractedRates = parsed.rates;
        confidenceFlags = parsed.confidenceFlags;
      } else {
        const parsed = parseCsvRateCard(
          await extractBinaryDocument(job.mimeType, buf),
        );
        extractedRates = parsed.rates;
        confidenceFlags = parsed.confidenceFlags;
      }
    } else if (input.csvText) {
      if (job.mimeType !== "text/csv") {
        throw new BadRequestException({
          code: "INVALID_FILE_SIGNATURE",
          message: "csvText payload is only valid for text/csv uploads",
        });
      }
      verifyMagicBytes(job.mimeType, Buffer.from(input.csvText, "utf8"));
      const parsed = parseCsvRateCard(input.csvText);
      extractedRates = parsed.rates;
      confidenceFlags = parsed.confidenceFlags;
    } else if (input.rows?.length) {
      extractedRates = input.rows;
    } else {
      throw new BadRequestException({
        code: "EMPTY_DOCUMENT_PAYLOAD",
        message: "Provide contentBase64, csvText, or rows to process",
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.rateCard.updateMany({
        where: { id: job.rateCardId, workspaceId: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const current = await tx.documentUploadJob.findFirst({
        where: { id: job.id, workspaceId: tenant.workspaceId },
      });
      if (!current || current.status === "cancelled")
        throw new ConflictException("This upload was cancelled");
      if (current.extractedVersionId)
        return this.getDocumentJob(tenant, job.id);
      const existingVersions = await tx.rateCardVersion.findMany({
        where: { workspaceId: tenant.workspaceId, rateCardId: job.rateCardId },
        orderBy: [{ versionNumber: "desc" }],
      });
      const nextVersionNumber = (existingVersions[0]?.versionNumber ?? 0) + 1;
      const versionId = randomUUID();
      const checksum = createHash("sha256")
        .update(JSON.stringify(extractedRates))
        .digest("hex");

      const createdVersion = await tx.rateCardVersion.create({
        data: {
          id: versionId,
          workspaceId: tenant.workspaceId,
          rateCardId: job.rateCardId,
          versionNumber: nextVersionNumber,
          status: "pending_review",
          sourceFilename: job.filename,
          mimeType: job.mimeType,
          sizeBytes: job.sizeBytes,
          checksum,
          extractedRates: extractedRates as unknown as Prisma.InputJsonValue[],
          confidenceFlags:
            confidenceFlags as unknown as Prisma.InputJsonValue[],
          confirmedByUserId: null,
          confirmedAt: null,
        },
      });

      await tx.documentUploadJob.updateMany({
        where: { id: job.id, workspaceId: tenant.workspaceId },
        data: {
          status: "extracted",
          extractedVersionId: versionId,
        },
      });

      const updatedJob = await tx.documentUploadJob.findFirst({
        where: { id: job.id, workspaceId: tenant.workspaceId },
      });

      return {
        id: job.id,
        workspaceId: job.workspaceId,
        rateCardId: job.rateCardId,
        filename: job.filename,
        mimeType: job.mimeType,
        sizeBytes: job.sizeBytes,
        status: updatedJob?.status ?? "extracted",
        errorMessage: null,
        extractedVersion: this.toVersionDto(createdVersion),
        updatedAt: (updatedJob?.updatedAt ?? new Date()).toISOString(),
      };
    });
  }

  async getDocumentJob(
    tenant: TenantContext,
    jobId: string,
  ): Promise<DocumentJobDto> {
    const job = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!job) {
      throw new NotFoundException({
        code: "UPLOAD_JOB_NOT_FOUND",
        message: "Document upload job not found",
      });
    }

    const version = job.extractedVersionId
      ? await this.prisma.rateCardVersion.findFirst({
          where: {
            id: job.extractedVersionId,
            workspaceId: tenant.workspaceId,
          },
        })
      : null;

    return {
      id: job.id,
      workspaceId: job.workspaceId,
      rateCardId: job.rateCardId,
      filename: job.filename,
      mimeType: job.mimeType,
      sizeBytes: job.sizeBytes,
      status: job.status,
      errorMessage: job.errorMessage,
      extractedVersion: version ? this.toVersionDto(version) : null,
      updatedAt: job.updatedAt.toISOString(),
    };
  }

  async confirmExtractedRates(
    tenant: TenantContext,
    jobId: string,
    input: ConfirmExtractedRatesInput,
  ): Promise<ConfirmRatesResponseDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const job = await tx.documentUploadJob.findFirst({
        where: { id: jobId, workspaceId: tenant.workspaceId },
      });
      if (!job || !job.extractedVersionId) {
        throw new NotFoundException({
          code: "EXTRACTED_VERSION_NOT_FOUND",
          message: "No extracted rate-card version found for this upload job",
        });
      }

      const claimed = await tx.documentUploadJob.updateMany({
        where: {
          id: job.id,
          workspaceId: tenant.workspaceId,
          status: "extracted",
        },
        data: { status: "confirmed" },
      });
      if (!claimed.count)
        throw new ConflictException(
          "These rates were already confirmed or the upload changed. Reload the library.",
        );
      await tx.rateCard.updateMany({
        where: { id: job.rateCardId, workspaceId: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const targetVersion = await tx.rateCardVersion.findFirst({
        where: { id: job.extractedVersionId, workspaceId: tenant.workspaceId },
      });
      if (!targetVersion) {
        throw new NotFoundException({
          code: "RATE_CARD_VERSION_NOT_FOUND",
          message: "Rate-card version not found",
        });
      }

      const rateCard = await tx.rateCard.findFirst({
        where: { id: job.rateCardId, workspaceId: tenant.workspaceId },
      });
      if (!rateCard) {
        throw new NotFoundException({
          code: "RATE_CARD_NOT_FOUND",
          message: "Rate card not found",
        });
      }

      if (rateCard.currentVersion > targetVersion.versionNumber)
        throw new ConflictException(
          "A newer rate version is already confirmed. Reload the library.",
        );
      const previousConfirmed =
        rateCard.currentVersion > 0
          ? await tx.rateCardVersion.findFirst({
              where: {
                workspaceId: tenant.workspaceId,
                rateCardId: rateCard.id,
                versionNumber: rateCard.currentVersion,
              },
            })
          : null;

      const now = new Date();
      await tx.rateCardVersion.updateMany({
        where: { id: targetVersion.id, workspaceId: tenant.workspaceId },
        data: {
          status: "confirmed",
          extractedRates: input.rates as unknown as Prisma.InputJsonValue[],
          confidenceFlags: [],
          confirmedByUserId: tenant.userId,
          confirmedAt: now,
        },
      });

      await tx.rateCard.updateMany({
        where: { id: rateCard.id, workspaceId: tenant.workspaceId },
        data: { currentVersion: targetVersion.versionNumber },
      });

      await tx.documentUploadJob.updateMany({
        where: { id: job.id, workspaceId: tenant.workspaceId },
        data: { status: "confirmed" },
      });

      const confirmedVersion = await tx.rateCardVersion.findFirst({
        where: { id: targetVersion.id, workspaceId: tenant.workspaceId },
      });

      const widgets = await tx.widget.findMany({
        where: { workspaceId: tenant.workspaceId, deletedAt: null },
      });
      const affectedWidgetIds = widgets
        .filter((w) => {
          const cfg = toRecord(w.config);
          return cfg.rateCardId === rateCard.id || w.id === input.widgetId;
        })
        .map((w) => w.id);

      const diff: RateCardDiffDto | null = previousConfirmed
        ? computeRateCardDiff({
            fromVersion: previousConfirmed.versionNumber,
            toVersion: targetVersion.versionNumber,
            oldRates: toRateItems(previousConfirmed.extractedRates),
            newRates: input.rates,
            affectedWidgetIds,
          })
        : null;

      if (input.widgetId) {
        const targetWidget = await tx.widget.findFirst({
          where: {
            id: input.widgetId,
            workspaceId: tenant.workspaceId,
            deletedAt: null,
          },
        });
        if (!targetWidget)
          throw new NotFoundException("Selected tool not found");
        if (targetWidget.status === "archived")
          throw new ConflictException(
            "Restore the tool before applying rates.",
          );
        const config = bindReviewedRates(targetWidget.config, input.rates);
        const saved = await tx.widget.updateMany({
          where: {
            id: targetWidget.id,
            workspaceId: tenant.workspaceId,
            deletedAt: null,
            revision: input.widgetRevision,
          },
          data: {
            config: {
              ...toRecord(targetWidget.config),
              ...config,
            } as unknown as Prisma.InputJsonValue,
            revision: { increment: 1 },
          },
        });
        if (!saved.count)
          throw new ConflictException(
            "The tool changed. Reload it before applying rates.",
          );
        const versions = await tx.widgetVersion.findMany({
          where: { widgetId: targetWidget.id, workspaceId: tenant.workspaceId },
          orderBy: [{ versionNumber: "desc" }],
          take: 1,
        });
        const versionNumber = (versions[0]?.versionNumber ?? 0) + 1;
        const version = await tx.widgetVersion.create({
          data: {
            id: randomUUID(),
            workspaceId: tenant.workspaceId,
            widgetId: targetWidget.id,
            versionNumber,
            status: "draft",
            checksum: computeConfigChecksum(config),
            config: config as unknown as Prisma.InputJsonValue,
            createdByUserId: tenant.userId,
          },
        });
        await tx.workspaceEvent.create({
          data: {
            id: randomUUID(),
            workspaceId: tenant.workspaceId,
            actorUserId: tenant.userId,
            action: "rate_card.applied_to_draft",
            entityType: "widget_version",
            entityId: version.id,
            summary: "Applied reviewed rates to a saved draft version",
            metadata: {
              widgetId: targetWidget.id,
              rateCardId: rateCard.id,
              rateCardVersion: targetVersion.versionNumber,
              versionNumber,
            },
          },
        });
      }

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "rate_card.confirmed",
          entityType: "rate_card",
          entityId: rateCard.id,
          summary: `Confirmed rate card "${rateCard.name}" v${targetVersion.versionNumber}`,
          metadata: { versionNumber: targetVersion.versionNumber },
        },
      });

      return {
        version: this.toVersionDto(confirmedVersion ?? targetVersion),
        diff,
      };
    });
    return {
      ...result,
      reviewedDraftWidget: input.widgetId
        ? await this.widgetsService.getWidget(tenant, input.widgetId)
        : null,
    };
  }

  async listRateCards(tenant: TenantContext): Promise<RateCardDto[]> {
    const rows = await this.prisma.rateCard.findMany({
      where: { workspaceId: tenant.workspaceId },
      orderBy: [{ updatedAt: "desc" }],
    });
    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspaceId,
      name: r.name,
      sourceType: r.sourceType,
      currentVersion: r.currentVersion,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async getRateCard(
    tenant: TenantContext,
    rateCardId: string,
  ): Promise<RateCardDto> {
    const card = await this.prisma.rateCard.findFirst({
      where: { id: rateCardId, workspaceId: tenant.workspaceId },
    });
    if (!card) {
      throw new NotFoundException({
        code: "RATE_CARD_NOT_FOUND",
        message: "Rate card not found",
      });
    }

    const versions = await this.prisma.rateCardVersion.findMany({
      where: { workspaceId: tenant.workspaceId, rateCardId },
      orderBy: [{ versionNumber: "desc" }],
    });

    return {
      id: card.id,
      workspaceId: card.workspaceId,
      name: card.name,
      sourceType: card.sourceType,
      currentVersion: card.currentVersion,
      updatedAt: card.updatedAt.toISOString(),
      versions: versions.map((v) => this.toVersionDto(v)),
    };
  }

  async diffRateCardVersions(
    tenant: TenantContext,
    rateCardId: string,
    fromVersion: number,
    toVersion: number,
  ): Promise<RateCardDiffDto> {
    const [fromRow, toRow, widgets] = await Promise.all([
      this.prisma.rateCardVersion.findFirst({
        where: {
          workspaceId: tenant.workspaceId,
          rateCardId,
          versionNumber: fromVersion,
        },
      }),
      this.prisma.rateCardVersion.findFirst({
        where: {
          workspaceId: tenant.workspaceId,
          rateCardId,
          versionNumber: toVersion,
        },
      }),
      this.prisma.widget.findMany({
        where: { workspaceId: tenant.workspaceId, deletedAt: null },
      }),
    ]);

    if (!fromRow || !toRow) {
      throw new NotFoundException({
        code: "RATE_CARD_VERSION_NOT_FOUND",
        message: "Requested rate-card versions were not found",
      });
    }

    const affectedWidgetIds = widgets
      .filter((w) => toRecord(w.config).rateCardId === rateCardId)
      .map((w) => w.id);

    return computeRateCardDiff({
      fromVersion,
      toVersion,
      oldRates: toRateItems(fromRow.extractedRates),
      newRates: toRateItems(toRow.extractedRates),
      affectedWidgetIds,
    });
  }
}
