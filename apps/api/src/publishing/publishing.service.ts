import { releaseHold } from "../common/release-check";
import { customerConfig } from "../widgets/universal-widget.schema";
import { buildDistribution, toOriginList } from "./distribution";
import { evaluateWithAddons } from "../runtime/customer-runtime.service";
import { getLocaleContract } from "../runtime/locale-contract";
import type {
  PublicEvaluateInput,
  PublicEvaluationResponseDto,
} from "../common/contracts";
import { EntitlementsService } from "../billing/entitlements.service";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  type ClientApprovalCreatedDto,
  type ClientApprovalPublicDto,
  type CreateClientApprovalInput,
  type CreatePreviewTokenInput,
  type DistributionConfigDto,
  type PreviewTokenCreatedDto,
  type PublicWidgetProjectionDto,
  type PublishWidgetInput,
  type RollbackWidgetInput,
  type SubmitClientApprovalInput,
  type WidgetVersionDto,
} from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";
import {
  type RulesWidgetConfig,
  validateWidgetRulesConfig,
} from "../rules/rules-engine";
import type { TenantContext } from "../tenancy/tenant-context";
import {
  evaluateSampleWidget,
  UniversalWidgetConfigSchema,
} from "../widgets/universal-widget.schema";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

@Injectable()
export class PublishingService {
  constructor(
    @Inject(EntitlementsService)
    private readonly entitlements: EntitlementsService,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  private assertVersionValidForPublish(config: Record<string, unknown>): void {
    const parsed = UniversalWidgetConfigSchema.safeParse(config);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "INVALID_WIDGET_SCHEMA",
        message: "Widget configuration failed schema validation before publish",
      });
    }
    const rulesCheck = validateWidgetRulesConfig(
      parsed.data as unknown as RulesWidgetConfig,
    );
    if (!rulesCheck.valid) {
      throw new BadRequestException({
        code: "INVALID_WIDGET_RULES",
        message:
          rulesCheck.errors[0]?.message ?? "Widget rules validation failed",
      });
    }
    evaluateSampleWidget(config, {});
  }

  async approveVersion(
    tenant: TenantContext,
    widgetId: string,
    versionId: string,
  ): Promise<WidgetVersionDto> {
    const widget = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const version = await this.prisma.widgetVersion.findFirst({
      where: { id: versionId, workspaceId: tenant.workspaceId, widgetId },
    });
    if (!version) {
      throw new NotFoundException({
        code: "WIDGET_VERSION_NOT_FOUND",
        message: "Widget version not found",
      });
    }

    const config = customerConfig(toRecord(version.config));
    if (widget.publishedVersionId !== version.id) {
      const message = releaseHold(widget.templateId, toRecord(version.config));
      if (message)
        throw new BadRequestException({ code: "PRIVATE_EXAMPLE", message });
    }
    this.assertVersionValidForPublish(config);

    const now = new Date();
    await this.prisma.widgetVersion.updateMany({
      where: { id: versionId, workspaceId: tenant.workspaceId, widgetId },
      data: {
        status: "approved",
        approvedByUserId: tenant.userId,
        approvedAt: now,
      },
    });

    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        actorUserId: tenant.userId,
        action: "widget_version.approved",
        entityType: "widget_version",
        entityId: versionId,
        summary: `Approved "${widget.name}" v${version.versionNumber}`,
        metadata: { widgetId, checksum: version.checksum },
      },
    });

    const updated = await this.prisma.widgetVersion.findFirst({
      where: { id: versionId, workspaceId: tenant.workspaceId, widgetId },
    });
    const row = updated ?? version;
    return {
      id: row.id,
      widgetId: row.widgetId,
      versionNumber: row.versionNumber,
      status: row.status,
      checksum: row.checksum,
      config: customerConfig(toRecord(row.config)),
      createdByUserId: row.createdByUserId,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async publishWidget(
    tenant: TenantContext,
    widgetId: string,
    input: PublishWidgetInput,
    ifMatchHeader: string | undefined,
  ): Promise<DistributionConfigDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const widget = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const version = await this.prisma.widgetVersion.findFirst({
      where: {
        id: input.versionId,
        workspaceId: tenant.workspaceId,
        widgetId,
      },
    });
    if (!version) {
      throw new NotFoundException({
        code: "WIDGET_VERSION_NOT_FOUND",
        message: "Widget version not found",
      });
    }

    if (version.status !== "approved" && version.status !== "published") {
      throw new ConflictException({
        code: "APPROVAL_REQUIRED",
        message: "Version must be business-approved before publishing",
      });
    }

    if (widget.publishedVersionId !== version.id) {
      const message = releaseHold(widget.templateId, toRecord(version.config));
      if (message)
        throw new BadRequestException({ code: "PRIVATE_EXAMPLE", message });
    }
    if (widget.status === "archived") {
      throw new ConflictException("Restore the tool before publishing.");
    }
    const capture = toRecord(toRecord(version.config).leadCapture);
    if (
      capture.enabled !== false &&
      (capture.channel === "both" || capture.channel === "whatsapp") &&
      !/^\d{6,15}$/.test(
        String(capture.whatsappNumber ?? "").replace(/[^0-9]/g, ""),
      )
    ) {
      throw new ConflictException(
        "Set the business WhatsApp number before publishing.",
      );
    }
    const allowedEmbedOrigins =
      input.allowedEmbedOrigins ?? toOriginList(widget.allowedEmbedOrigins);

    await this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      // Public links use a global slug, while draft slugs are workspace scoped.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${widget.slug}))`;
      const collision = await tx.widget.findFirst({
        where: {
          slug: widget.slug,
          status: "published",
          deletedAt: null,
          id: { not: widgetId },
        },
        select: { id: true },
      });
      if (collision)
        throw new ConflictException(
          "This public link is already in use. Duplicate the tool for a new link.",
        );
      const access = await this.entitlements.read(tenant.workspaceId);
      const branding = toRecord(toRecord(version.config).branding);
      if (branding.showPoweredBy === false && !access.limits.brandingRemoval)
        throw new HttpException(
          {
            code: "BRANDING_REQUIRED",
            message:
              "Your plan includes BuildKit branding. Upgrade or enable the branding before publishing.",
          },
          402,
        );

      const updated = await tx.widget.updateMany({
        where: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          revision: expectedRevision,
        },
        data: {
          status: "published",
          publishedVersionId: version.id,
          allowedEmbedOrigins:
            allowedEmbedOrigins as unknown as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Widget was modified concurrently during publish",
        });
      }

      // Demote any previously published version so only one version is active
      await tx.widgetVersion.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          widgetId,
          status: "published",
        },
        data: { status: "approved" },
      });

      await tx.widgetVersion.updateMany({
        where: { id: version.id, workspaceId: tenant.workspaceId, widgetId },
        data: { status: "published", publishedAt: new Date() },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.published",
          entityType: "widget",
          entityId: widgetId,
          summary: `Published "${widget.name}" v${version.versionNumber}`,
          metadata: { versionId: version.id, checksum: version.checksum },
        },
      });
    });

    return buildDistribution({
      widgetId: widget.id,
      slug: widget.slug,
      versionId: version.id,
      versionNumber: version.versionNumber,
      checksum: version.checksum,
      allowedEmbedOrigins,
    });
  }

  async unpublishWidget(
    tenant: TenantContext,
    widgetId: string,
    ifMatchHeader: string | undefined,
  ): Promise<{ widgetId: string; status: "draft" }> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const widget = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.widget.updateMany({
        where: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          revision: expectedRevision,
        },
        data: {
          status: "draft",
          publishedVersionId: null,
          revision: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Widget was modified concurrently",
        });
      }

      await tx.widgetVersion.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          widgetId,
          status: "published",
        },
        data: { status: "approved" },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.unpublished",
          entityType: "widget",
          entityId: widgetId,
          summary: `Unpublished "${widget.name}"`,
          metadata: {},
        },
      });
    });

    return { widgetId, status: "draft" };
  }

  async rollbackWidget(
    tenant: TenantContext,
    widgetId: string,
    input: RollbackWidgetInput,
    ifMatchHeader: string | undefined,
  ): Promise<DistributionConfigDto> {
    return this.publishWidget(
      tenant,
      widgetId,
      { versionId: input.targetVersionId },
      ifMatchHeader,
    );
  }

  async createPreviewToken(
    tenant: TenantContext,
    widgetId: string,
    input: CreatePreviewTokenInput,
  ): Promise<PreviewTokenCreatedDto> {
    const widget = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }
    const version = await this.prisma.widgetVersion.findFirst({
      where: {
        id: input.versionId,
        workspaceId: tenant.workspaceId,
        widgetId,
      },
    });
    if (!version) {
      throw new NotFoundException({
        code: "WIDGET_VERSION_NOT_FOUND",
        message: "Widget version not found",
      });
    }

    const rawToken = randomBytes(24).toString("base64url");
    const id = randomUUID();
    const expiresAt = new Date(
      Date.now() + input.expiresInHours * 60 * 60 * 1000,
    );

    await this.prisma.previewToken.create({
      data: {
        id,
        workspaceId: tenant.workspaceId,
        widgetId,
        versionId: version.id,
        tokenHash: hashToken(rawToken),
        expiresAt,
        revokedAt: null,
        createdByUserId: tenant.userId,
      },
    });

    const base =
      process.env.PUBLIC_WIDGET_ORIGIN ||
      process.env.STUDIO_ORIGIN ||
      "https://app.buildkit.local";
    return {
      id,
      widgetId,
      versionId: version.id,
      token: rawToken,
      previewUrl: `${base}/preview/${rawToken}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async revokePreviewToken(
    tenant: TenantContext,
    tokenId: string,
  ): Promise<{ id: string; revoked: true }> {
    const res = await this.prisma.previewToken.updateMany({
      where: { id: tokenId, workspaceId: tenant.workspaceId },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) {
      throw new NotFoundException({
        code: "PREVIEW_TOKEN_NOT_FOUND",
        message: "Preview token not found",
      });
    }
    return { id: tokenId, revoked: true };
  }

  async getPublicWidgetBySlug(slug: string): Promise<{
    projection: PublicWidgetProjectionDto;
    allowedEmbedOrigins: string[];
  }> {
    const widget = await this.prisma.widget.findFirst({
      where: { slug, status: "published", deletedAt: null },
    });
    if (!widget || !widget.publishedVersionId) {
      throw new NotFoundException({
        code: "PUBLIC_WIDGET_NOT_FOUND",
        message: "Published widget not found",
      });
    }

    const version = await this.prisma.widgetVersion.findFirst({
      where: {
        id: widget.publishedVersionId,
        workspaceId: widget.workspaceId,
        widgetId: widget.id,
      },
    });
    if (!version) {
      throw new NotFoundException({
        code: "PUBLIC_WIDGET_NOT_FOUND",
        message: "Published widget version not found",
      });
    }

    const access = await this.entitlements.read(widget.workspaceId);
    const publicConfig = customerConfig(toRecord(version.config));
    if (!access.limits.brandingRemoval)
      publicConfig.branding = {
        ...toRecord(publicConfig.branding),
        showPoweredBy: true,
      };
    // Strictly allowlisted public projection: strips workspaceId, createdByUserId, internal metadata
    return {
      projection: {
        slug: widget.slug,
        name: widget.name,
        versionNumber: version.versionNumber,
        versionChecksum: version.checksum,
        isPreview: false,
        config: publicConfig,
      },
      allowedEmbedOrigins: toOriginList(widget.allowedEmbedOrigins),
    };
  }

  async evaluateSecurePreview(
    token: string,
    input: PublicEvaluateInput,
  ): Promise<PublicEvaluationResponseDto> {
    const preview = await this.getSecurePreviewByToken(token);
    if (
      input.versionChecksum &&
      input.versionChecksum !== preview.versionChecksum
    )
      throw new ConflictException({
        code: "STALE_WIDGET_VERSION",
        message: "Reload the review link before continuing.",
      });
    const result = evaluateWithAddons({
      config: preview.config,
      inputs: input.inputs,
      acceptedAddonIds: input.acceptedAddonIds,
      declinedAddonIds: input.declinedAddonIds,
    });
    return {
      ...result,
      slug: preview.slug,
      versionNumber: preview.versionNumber,
      versionChecksum: preview.versionChecksum,
      localeContract: getLocaleContract(input.locale ?? "en"),
    };
  }

  async getSecurePreviewByToken(
    rawToken: string,
  ): Promise<PublicWidgetProjectionDto> {
    const tokenRow = await this.prisma.previewToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!tokenRow) {
      throw new NotFoundException({
        code: "PREVIEW_TOKEN_NOT_FOUND",
        message: "Preview link not found",
      });
    }
    if (tokenRow.revokedAt) {
      throw new GoneException({
        code: "PREVIEW_TOKEN_REVOKED",
        message: "Preview link has been revoked",
      });
    }
    if (tokenRow.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "PREVIEW_TOKEN_EXPIRED",
        message: "Preview link has expired",
      });
    }

    const [widget, version] = await Promise.all([
      this.prisma.widget.findFirst({
        where: {
          id: tokenRow.widgetId,
          workspaceId: tokenRow.workspaceId,
          deletedAt: null,
        },
      }),
      this.prisma.widgetVersion.findFirst({
        where: {
          id: tokenRow.versionId,
          workspaceId: tokenRow.workspaceId,
          widgetId: tokenRow.widgetId,
        },
      }),
    ]);

    if (!widget || !version) {
      throw new NotFoundException({
        code: "PREVIEW_TARGET_NOT_FOUND",
        message: "Previewed widget version no longer exists",
      });
    }

    return {
      slug: widget.slug,
      name: widget.name,
      versionNumber: version.versionNumber,
      versionChecksum: version.checksum,
      isPreview: true,
      config: customerConfig(toRecord(version.config)),
    };
  }

  async createClientApprovalRequest(
    tenant: TenantContext,
    widgetId: string,
    input: CreateClientApprovalInput,
  ): Promise<ClientApprovalCreatedDto> {
    const widget = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const version = await this.prisma.widgetVersion.findFirst({
      where: {
        id: input.versionId,
        workspaceId: tenant.workspaceId,
        widgetId,
      },
    });
    if (!version) {
      throw new NotFoundException({
        code: "WIDGET_VERSION_NOT_FOUND",
        message: "Widget version not found",
      });
    }

    const rawToken = randomBytes(24).toString("base64url");
    const id = randomUUID();
    const expiresAt = new Date(
      Date.now() + input.expiresInHours * 60 * 60 * 1000,
    );

    const created = await this.prisma.clientApprovalRequest.create({
      data: {
        id,
        workspaceId: tenant.workspaceId,
        widgetId,
        versionId: version.id,
        versionChecksum: version.checksum,
        invitedEmail: input.invitedEmail.toLowerCase(),
        tokenHash: hashToken(rawToken),
        status: "pending",
        termsVersion: input.termsVersion,
        acceptedByEmail: null,
        acceptedAt: null,
        notes: null,
        expiresAt,
        revokedAt: null,
        createdByUserId: tenant.userId,
      },
    });

    const base =
      process.env.PUBLIC_WIDGET_ORIGIN ||
      process.env.STUDIO_ORIGIN ||
      "https://app.buildkit.local";
    return {
      id: created.id,
      widgetName: widget.name,
      versionNumber: version.versionNumber,
      versionChecksum: created.versionChecksum,
      invitedEmail: created.invitedEmail,
      status: created.status,
      termsVersion: created.termsVersion,
      canPublish: false,
      acceptedByEmail: null,
      acceptedAt: null,
      expiresAt: created.expiresAt.toISOString(),
      config: customerConfig(toRecord(version.config)),
      token: rawToken,
      approvalUrl: `${base}/approve/${rawToken}`,
    };
  }

  async revokeClientApproval(
    tenant: TenantContext,
    approvalId: string,
  ): Promise<{ id: string; status: "revoked" }> {
    const res = await this.prisma.clientApprovalRequest.updateMany({
      where: { id: approvalId, workspaceId: tenant.workspaceId },
      data: { status: "revoked", revokedAt: new Date() },
    });
    if (res.count === 0) {
      throw new NotFoundException({
        code: "CLIENT_APPROVAL_NOT_FOUND",
        message: "Client approval request not found",
      });
    }
    return { id: approvalId, status: "revoked" };
  }

  async getClientApprovalByToken(
    rawToken: string,
  ): Promise<ClientApprovalPublicDto> {
    const req = await this.prisma.clientApprovalRequest.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!req) {
      throw new NotFoundException({
        code: "CLIENT_APPROVAL_NOT_FOUND",
        message: "Client approval request not found",
      });
    }
    if (req.revokedAt || req.status === "revoked") {
      throw new GoneException({
        code: "CLIENT_APPROVAL_REVOKED",
        message: "Client approval link has been revoked",
      });
    }
    if (req.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "CLIENT_APPROVAL_EXPIRED",
        message: "Client approval link has expired",
      });
    }

    const [widget, version] = await Promise.all([
      this.prisma.widget.findFirst({
        where: {
          id: req.widgetId,
          workspaceId: req.workspaceId,
          deletedAt: null,
        },
      }),
      this.prisma.widgetVersion.findFirst({
        where: {
          id: req.versionId,
          workspaceId: req.workspaceId,
          widgetId: req.widgetId,
        },
      }),
    ]);

    if (!widget || !version) {
      throw new NotFoundException({
        code: "CLIENT_APPROVAL_TARGET_NOT_FOUND",
        message: "Approval target widget version not found",
      });
    }

    return {
      id: req.id,
      widgetName: widget.name,
      versionNumber: version.versionNumber,
      versionChecksum: req.versionChecksum,
      invitedEmail: req.invitedEmail,
      status: req.status,
      termsVersion: req.termsVersion,
      canPublish: false,
      acceptedByEmail: req.acceptedByEmail,
      acceptedAt: req.acceptedAt ? req.acceptedAt.toISOString() : null,
      expiresAt: req.expiresAt.toISOString(),
      config: customerConfig(toRecord(version.config)),
    };
  }

  async submitClientApproval(
    rawToken: string,
    input: SubmitClientApprovalInput,
  ): Promise<ClientApprovalPublicDto> {
    const req = await this.prisma.clientApprovalRequest.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!req) {
      throw new NotFoundException({
        code: "CLIENT_APPROVAL_NOT_FOUND",
        message: "Client approval request not found",
      });
    }
    if (req.revokedAt || req.status === "revoked") {
      throw new GoneException({
        code: "CLIENT_APPROVAL_REVOKED",
        message: "Client approval link has been revoked",
      });
    }
    if (req.expiresAt.getTime() <= Date.now()) {
      throw new GoneException({
        code: "CLIENT_APPROVAL_EXPIRED",
        message: "Client approval link has expired",
      });
    }
    if (req.status !== "pending") {
      throw new ConflictException({
        code: "CLIENT_APPROVAL_ALREADY_RECORDED",
        message: "Client approval decision has already been recorded",
      });
    }
    if (input.email.toLowerCase() !== req.invitedEmail.toLowerCase()) {
      throw new ForbiddenException({
        code: "IDENTITY_MISMATCH",
        message: "Email does not match the invited client identity",
      });
    }

    const now = new Date();
    const updated = await this.prisma.clientApprovalRequest.updateMany({
      where: { id: req.id, status: "pending" },
      data: {
        status: input.decision,
        acceptedByEmail: input.email.toLowerCase(),
        acceptedAt: now,
        notes: input.notes ?? null,
      },
    });
    if (updated.count === 0) {
      throw new ConflictException({
        code: "CLIENT_APPROVAL_ALREADY_RECORDED",
        message: "Client approval decision has already been recorded",
      });
    }

    // Explicitly NEVER publishes widget or grants workspace permissions.
    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: req.workspaceId,
        actorUserId: null,
        action: `client_approval.${input.decision}`,
        entityType: "client_approval_request",
        entityId: req.id,
        summary: `Client ${input.email.toLowerCase()} ${input.decision} version checksum ${req.versionChecksum.slice(0, 8)}`,
        metadata: {
          widgetId: req.widgetId,
          versionId: req.versionId,
          termsVersion: req.termsVersion,
        },
      },
    });

    return this.getClientApprovalByToken(rawToken);
  }
}
