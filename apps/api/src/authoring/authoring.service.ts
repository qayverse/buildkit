import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
  type ConfirmExtractedRatesInput,
  type ConfirmRatesResponseDto,
  type DocumentJobDto,
  type GenerateDraftInput,
  type GenerateDraftResponseDto,
  type PlanTier,
  type ProcessDocumentInput,
  type ProposeEditInput,
  type ProposeEditResponseDto,
  type RateCardDiffDto,
  type RateCardDto,
  type RateCardVersionDto,
  type RateItemDto,
  type RequestUploadUrlInput,
  type UploadUrlResponseDto,
} from '../common/contracts';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../tenancy/tenant-context';
import { WidgetsService } from '../widgets/widgets.service';
import { AiProviderAdapter } from './ai-provider.adapter';
import {
  parseCsvRateCard,
  validateUploadMetadata,
  verifyMagicBytes,
} from './document-parser';
import { computeRateCardDiff } from './rate-card-diff';

const AI_CREDIT_LIMITS: Record<PlanTier, number | null> = {
  free: 10,
  creator: 100,
  business: 500,
  agency: 2000,
  white_label: null,
};

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function toRateItems(value: unknown): RateItemDto[] {
  return Array.isArray(value) ? (value as RateItemDto[]) : [];
}

function toConfidenceFlags(
  value: unknown,
): { itemId: string; level: 'medium' | 'low'; reason: string }[] {
  return Array.isArray(value)
    ? (value as { itemId: string; level: 'medium' | 'low'; reason: string }[])
    : [];
}

@Injectable()
export class AuthoringService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(AiProviderAdapter)
    private readonly aiAdapter: AiProviderAdapter,
    @Inject(WidgetsService)
    private readonly widgetsService: WidgetsService,
  ) {}

  private async checkAndReserveAiCredits(
    workspaceId: string,
    creditsNeeded: number,
  ): Promise<{ limit: number | null; used: number }> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, planTier: true },
    });
    if (!workspace) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found',
      });
    }

    const planTier: PlanTier = workspace.planTier ?? 'free';
    const limit = AI_CREDIT_LIMITS[planTier];
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const agg = await this.prisma.aiUsageEvent.aggregate({
      where: {
        workspaceId,
        status: 'succeeded',
        createdAt: { gte: monthStart },
      },
      _sum: { creditsUsed: true },
    });

    const used = agg._sum.creditsUsed ?? 0;
    if (limit !== null && used + creditsNeeded > limit) {
      throw new HttpException(
        {
          code: 'AI_CREDITS_EXHAUSTED',
          message: 'Workspace AI credit limit reached for the current billing period',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return { limit, used };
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
    const { limit, used } = await this.checkAndReserveAiCredits(
      tenant.workspaceId,
      creditsUsed,
    );

    const generated = await this.aiAdapter.generateDraft(input, signal);

    await this.prisma.aiUsageEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        userId: tenant.userId,
        action: 'generate_draft',
        creditsUsed,
        model: generated.model,
        status: 'succeeded',
      },
    });

    return {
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
        code: 'WIDGET_NOT_FOUND',
        message: 'Widget not found',
      });
    }

    const creditsUsed = 1;
    const { limit, used } = await this.checkAndReserveAiCredits(
      tenant.workspaceId,
      creditsUsed,
    );

    const proposed = await this.aiAdapter.proposeEdit(
      {
        currentConfig: toRecord(widget.config),
        instruction: input.instruction,
      },
      signal,
    );

    await this.prisma.aiUsageEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        userId: tenant.userId,
        action: 'propose_edit',
        creditsUsed,
        model: proposed.model,
        status: 'succeeded',
      },
    });

    return {
      widgetId: widget.id,
      requiresReview: true,
      autoPublished: false,
      diffSummary: proposed.diffSummary,
      proposedConfig: proposed.proposedConfig as unknown as Record<string, unknown>,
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
      input.mimeType === 'text/csv'
        ? 'csv'
        : input.mimeType === 'application/pdf'
          ? 'pdf'
          : 'xlsx';

    if (rateCardId) {
      const existing = await this.prisma.rateCard.findFirst({
        where: { id: rateCardId, workspaceId: tenant.workspaceId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: 'RATE_CARD_NOT_FOUND',
          message: 'Rate card not found',
        });
      }
    } else {
      rateCardId = randomUUID();
      await this.prisma.rateCard.create({
        data: {
          id: rateCardId,
          workspaceId: tenant.workspaceId,
          name: input.rateCardName ?? input.filename.replace(/\.[^.]+$/, ''),
          sourceType,
          currentVersion: 0,
          createdByUserId: tenant.userId,
        },
      });
    }

    const jobId = randomUUID();
    const storageKey = `workspaces/${tenant.workspaceId}/rate-cards/${rateCardId}/${jobId}-${input.filename}`;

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
        status: 'pending_upload',
        errorMessage: null,
        extractedVersionId: null,
      },
    });

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    return {
      jobId,
      rateCardId,
      uploadUrl: `https://storage.buildkit.local/upload/${storageKey}?expires=${encodeURIComponent(expiresAt)}`,
      storageKey,
      maxSizeBytes: 10 * 1024 * 1024,
      expiresAt,
    };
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
        code: 'UPLOAD_JOB_NOT_FOUND',
        message: 'Document upload job not found',
      });
    }

    let extractedRates: RateItemDto[] = [];
    let confidenceFlags: { itemId: string; level: 'medium' | 'low'; reason: string }[] = [];

    if (input.contentBase64) {
      const buf = Buffer.from(input.contentBase64, 'base64');
      verifyMagicBytes(job.mimeType, buf);
      if (job.mimeType === 'text/csv') {
        const parsed = parseCsvRateCard(buf.toString('utf8'));
        extractedRates = parsed.rates;
        confidenceFlags = parsed.confidenceFlags;
      } else if (input.rows?.length) {
        extractedRates = input.rows;
      } else {
        throw new BadRequestException({
          code: 'EXTRACTION_REQUIRES_ROWS',
          message: 'Binary PDF/XLSX extraction requires parsed rows or OCR worker output',
        });
      }
    } else if (input.csvText) {
      if (job.mimeType !== 'text/csv') {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'csvText payload is only valid for text/csv uploads',
        });
      }
      verifyMagicBytes(job.mimeType, Buffer.from(input.csvText, 'utf8'));
      const parsed = parseCsvRateCard(input.csvText);
      extractedRates = parsed.rates;
      confidenceFlags = parsed.confidenceFlags;
    } else if (input.rows?.length) {
      extractedRates = input.rows;
    } else {
      throw new BadRequestException({
        code: 'EMPTY_DOCUMENT_PAYLOAD',
        message: 'Provide contentBase64, csvText, or rows to process',
      });
    }

    const existingVersions = await this.prisma.rateCardVersion.findMany({
      where: { workspaceId: tenant.workspaceId, rateCardId: job.rateCardId },
      orderBy: [{ versionNumber: 'desc' }],
    });
    const nextVersionNumber = (existingVersions[0]?.versionNumber ?? 0) + 1;
    const versionId = randomUUID();
    const checksum = createHash('sha256')
      .update(JSON.stringify(extractedRates))
      .digest('hex');

    const createdVersion = await this.prisma.rateCardVersion.create({
      data: {
        id: versionId,
        workspaceId: tenant.workspaceId,
        rateCardId: job.rateCardId,
        versionNumber: nextVersionNumber,
        status: 'pending_review',
        sourceFilename: job.filename,
        mimeType: job.mimeType,
        sizeBytes: job.sizeBytes,
        checksum,
        extractedRates: extractedRates as unknown as Prisma.InputJsonValue[],
        confidenceFlags: confidenceFlags as unknown as Prisma.InputJsonValue[],
        confirmedByUserId: null,
        confirmedAt: null,
      },
    });

    await this.prisma.documentUploadJob.updateMany({
      where: { id: job.id, workspaceId: tenant.workspaceId },
      data: {
        status: 'extracted',
        extractedVersionId: versionId,
      },
    });

    const updatedJob = await this.prisma.documentUploadJob.findFirst({
      where: { id: job.id, workspaceId: tenant.workspaceId },
    });

    return {
      id: job.id,
      workspaceId: job.workspaceId,
      rateCardId: job.rateCardId,
      filename: job.filename,
      mimeType: job.mimeType,
      sizeBytes: job.sizeBytes,
      status: updatedJob?.status ?? 'extracted',
      errorMessage: null,
      extractedVersion: this.toVersionDto(createdVersion),
      updatedAt: (updatedJob?.updatedAt ?? new Date()).toISOString(),
    };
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
        code: 'UPLOAD_JOB_NOT_FOUND',
        message: 'Document upload job not found',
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
    const job = await this.prisma.documentUploadJob.findFirst({
      where: { id: jobId, workspaceId: tenant.workspaceId },
    });
    if (!job || !job.extractedVersionId) {
      throw new NotFoundException({
        code: 'EXTRACTED_VERSION_NOT_FOUND',
        message: 'No extracted rate-card version found for this upload job',
      });
    }

    const targetVersion = await this.prisma.rateCardVersion.findFirst({
      where: { id: job.extractedVersionId, workspaceId: tenant.workspaceId },
    });
    if (!targetVersion) {
      throw new NotFoundException({
        code: 'RATE_CARD_VERSION_NOT_FOUND',
        message: 'Rate-card version not found',
      });
    }

    const rateCard = await this.prisma.rateCard.findFirst({
      where: { id: job.rateCardId, workspaceId: tenant.workspaceId },
    });
    if (!rateCard) {
      throw new NotFoundException({
        code: 'RATE_CARD_NOT_FOUND',
        message: 'Rate card not found',
      });
    }

    const previousConfirmed =
      rateCard.currentVersion > 0
        ? await this.prisma.rateCardVersion.findFirst({
            where: {
              workspaceId: tenant.workspaceId,
              rateCardId: rateCard.id,
              versionNumber: rateCard.currentVersion,
            },
          })
        : null;

    const now = new Date();
    await this.prisma.rateCardVersion.updateMany({
      where: { id: targetVersion.id, workspaceId: tenant.workspaceId },
      data: {
        status: 'confirmed',
        extractedRates: input.rates as unknown as Prisma.InputJsonValue[],
        confidenceFlags: [],
        confirmedByUserId: tenant.userId,
        confirmedAt: now,
      },
    });

    await this.prisma.rateCard.updateMany({
      where: { id: rateCard.id, workspaceId: tenant.workspaceId },
      data: { currentVersion: targetVersion.versionNumber },
    });

    await this.prisma.documentUploadJob.updateMany({
      where: { id: job.id, workspaceId: tenant.workspaceId },
      data: { status: 'confirmed' },
    });

    const confirmedVersion = await this.prisma.rateCardVersion.findFirst({
      where: { id: targetVersion.id, workspaceId: tenant.workspaceId },
    });

    const widgets = await this.prisma.widget.findMany({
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

    let reviewedDraftWidget = null;
    if (input.widgetId) {
      const targetWidget = await this.prisma.widget.findFirst({
        where: {
          id: input.widgetId,
          workspaceId: tenant.workspaceId,
          deletedAt: null,
        },
      });
      if (targetWidget) {
        // Creates a reviewed draft checkpoint; never alters published live prices.
        await this.widgetsService.createCheckpoint(tenant, targetWidget.id);
        reviewedDraftWidget = await this.widgetsService.getWidget(
          tenant,
          targetWidget.id,
        );
      }
    }

    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        actorUserId: tenant.userId,
        action: 'rate_card.confirmed',
        entityType: 'rate_card',
        entityId: rateCard.id,
        summary: `Confirmed rate card "${rateCard.name}" v${targetVersion.versionNumber}`,
        metadata: { versionNumber: targetVersion.versionNumber },
      },
    });

    return {
      version: this.toVersionDto(confirmedVersion ?? targetVersion),
      diff,
      reviewedDraftWidget,
    };
  }

  async listRateCards(tenant: TenantContext): Promise<RateCardDto[]> {
    const rows = await this.prisma.rateCard.findMany({
      where: { workspaceId: tenant.workspaceId },
      orderBy: [{ updatedAt: 'desc' }],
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
        code: 'RATE_CARD_NOT_FOUND',
        message: 'Rate card not found',
      });
    }

    const versions = await this.prisma.rateCardVersion.findMany({
      where: { workspaceId: tenant.workspaceId, rateCardId },
      orderBy: [{ versionNumber: 'desc' }],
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
        code: 'RATE_CARD_VERSION_NOT_FOUND',
        message: 'Requested rate-card versions were not found',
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
