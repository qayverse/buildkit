import { customerConfig } from "../widgets/universal-widget.schema";
import { buildDistribution, toOriginList } from "../publishing/distribution";
import {
  assertTemplateAvailable,
  unavailableTemplates,
} from "../discovery/template-publication";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import {
  type CreateWidgetInput,
  type DuplicateWidgetInput,
  type ListWidgetsQueryInput,
  type PageDto,
  type RenameWidgetInput,
  type SampleSimulationDto,
  type SimulateWidgetInput,
  type TemplateSummaryDto,
  UuidSchema,
  type ValidateRulesResponseDto,
  type WidgetDetailDto,
  type WidgetDraftDto,
  type WidgetVersionDto,
} from "../common/contracts";
import { preserveManualOverrides } from "../business/facts";
import { RulesEngineError } from "../rules/expression";
import {
  type RulesWidgetConfig,
  validateWidgetRulesConfig,
} from "../rules/rules-engine";
import {
  evaluateSampleWidget,
  type UniversalWidgetConfig,
  UniversalWidgetConfigSchema,
} from "./universal-widget.schema";
import {
  findSystemTemplate,
  listSystemTemplates,
} from "../discovery/template-catalogue";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";

interface WidgetCursorPayload {
  id: string;
}

function encodeCursor(id: string): string {
  return Buffer.from(
    JSON.stringify({ id } satisfies WidgetCursorPayload),
    "utf8",
  ).toString("base64url");
}

function decodeCursor(raw: string): string {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as Partial<WidgetCursorPayload>;
    if (
      typeof parsed.id !== "string" ||
      !UuidSchema.safeParse(parsed.id).success
    ) {
      throw new Error("Invalid cursor");
    }
    return parsed.id;
  } catch {
    throw new BadRequestException({
      code: "INVALID_CURSOR",
      message: "Widget pagination cursor is invalid",
    });
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function computeConfigChecksum(config: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(config)).digest("hex");
}

@Injectable()
export class WidgetsService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  private toDraftDto(row: {
    id: string;
    workspaceId: string;
    name: string;
    slug: string;
    templateId: string;
    templateVersion: string;
    status: "draft" | "published" | "archived";
    config: unknown;
    revision: number;
    updatedAt: Date;
  }): WidgetDraftDto {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      slug: row.slug,
      templateId: row.templateId,
      templateVersion: row.templateVersion,
      status: row.status,
      config: customerConfig(toRecord(row.config)),
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listWidgets(
    tenant: TenantContext,
    query: ListWidgetsQueryInput,
  ): Promise<PageDto<WidgetDraftDto>> {
    const afterId = query.cursor ? decodeCursor(query.cursor) : null;
    const orderBy: Prisma.WidgetOrderByWithRelationInput[] =
      query.sort === "name_asc"
        ? [{ name: "asc" }, { id: "asc" }]
        : query.sort === "updated_asc"
          ? [{ updatedAt: "asc" }, { id: "asc" }]
          : [{ updatedAt: "desc" }, { id: "desc" }];

    const where: Prisma.WidgetWhereInput = {
      workspaceId: tenant.workspaceId,
      ...(query.includeDeleted ? {} : { deletedAt: null }),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { slug: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    if (
      afterId &&
      !(await this.prisma.widget.findFirst({
        where: {
          id: afterId,
          workspaceId: tenant.workspaceId,
          ...(query.includeDeleted ? {} : { deletedAt: null }),
        },
      }))
    ) {
      throw new BadRequestException({
        code: "INVALID_CURSOR",
        message: "Pagination cursor is no longer available",
      });
    }
    const slice = await this.prisma.widget.findMany({
      where,
      orderBy,
      take: query.limit + 1,
      ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}),
    });
    const hasMore = slice.length > query.limit;
    const pageRows = hasMore ? slice.slice(0, query.limit) : slice;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((r) => this.toDraftDto(r)),
      nextCursor: hasMore && last ? encodeCursor(last.id) : null,
    };
  }

  async createWidget(
    tenant: TenantContext,
    input: CreateWidgetInput,
  ): Promise<WidgetDetailDto> {
    const existingSlug = await this.prisma.widget.findFirst({
      where: { workspaceId: tenant.workspaceId, slug: input.slug },
    });
    if (existingSlug) {
      throw new ConflictException({
        code: "WIDGET_SLUG_TAKEN",
        message: "A widget with this slug already exists in the workspace",
      });
    }

    let templateId = "blank";
    let templateVersion = "1.0.0";
    let baseConfig: Record<string, unknown> = {
      fields: [],
      pricing: {},
    };

    if (input.source === "template") {
      if (!input.templateId) {
        throw new BadRequestException({
          code: "TEMPLATE_REQUIRED",
          message: "templateId is required when source is template",
        });
      }
      await assertTemplateAvailable(this.prisma, input.templateId);
      const template = findSystemTemplate(input.templateId);
      if (!template) {
        throw new BadRequestException({
          code: "UNKNOWN_TEMPLATE",
          message: "Selected template does not exist",
        });
      }
      if (input.templateVersion && input.templateVersion !== template.version)
        throw new BadRequestException({
          code: "TEMPLATE_CHANGED",
          message:
            "This example has changed. Reopen the library and review the new sample.",
        });
      templateId = template.id;
      templateVersion = template.version;
      baseConfig = {
        ...template.defaultConfig,
        currency: template.defaultCurrency,
      };
    } else if (input.source === "prompt") {
      templateId = input.templateId ?? "prompt-draft";
    }

    const candidate = input.config
      ? { ...baseConfig, ...input.config }
      : baseConfig;
    const parsedConfig = UniversalWidgetConfigSchema.safeParse(candidate);
    if (!parsedConfig.success)
      throw new BadRequestException({
        code: "INVALID_WIDGET_CONFIG",
        message: "Review the widget configuration",
      });
    const config = parsedConfig.data;
    const widgetId = randomUUID();
    const versionId = randomUUID();
    const checksum = computeConfigChecksum(config);

    await this.prisma.$transaction(async (tx) => {
      await tx.widget.create({
        data: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          createdByUserId: tenant.userId,
          name: input.name,
          slug: input.slug,
          templateId,
          templateVersion,
          status: "draft",
          config: config as Prisma.InputJsonValue,
          revision: 1,
        },
      });

      await tx.widgetVersion.create({
        data: {
          id: versionId,
          workspaceId: tenant.workspaceId,
          widgetId,
          versionNumber: 1,
          status: "draft",
          checksum,
          config: config as Prisma.InputJsonValue,
          createdByUserId: tenant.userId,
        },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.created",
          entityType: "widget",
          entityId: widgetId,
          summary: `Created widget "${input.name}" (${input.source})`,
          metadata: { source: input.source, templateId, slug: input.slug },
        },
      });
    });

    return this.getWidget(tenant, widgetId);
  }

  async getWidget(
    tenant: TenantContext,
    widgetId: string,
  ): Promise<WidgetDetailDto> {
    const row = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId },
    });
    if (!row) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const versions = await this.prisma.widgetVersion.findMany({
      where: { workspaceId: tenant.workspaceId, widgetId },
      orderBy: [{ versionNumber: "desc" }],
    });

    const live =
      row.status === "published" && !row.deletedAt
        ? versions.find((v) => v.id === row.publishedVersionId)
        : undefined;
    const allowedEmbedOrigins = toOriginList(row.allowedEmbedOrigins);
    return {
      ...this.toDraftDto(row),
      publishedVersionId: live?.id ?? null,
      allowedEmbedOrigins,
      distribution: live
        ? buildDistribution({
            widgetId: row.id,
            slug: row.slug,
            versionId: live.id,
            versionNumber: live.versionNumber,
            checksum: live.checksum,
            allowedEmbedOrigins,
          })
        : null,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      versions: versions.map((v) => ({
        id: v.id,
        widgetId: v.widgetId,
        versionNumber: v.versionNumber,
        status: v.status,
        checksum: v.checksum,
        config: customerConfig(toRecord(v.config)),
        createdByUserId: v.createdByUserId,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  }

  async duplicateWidget(
    tenant: TenantContext,
    widgetId: string,
    input: DuplicateWidgetInput,
  ): Promise<WidgetDetailDto> {
    const source = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!source) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const newName = input.name ?? `${source.name} (Copy)`;
    const baseSlug =
      input.slug ?? `${source.slug}-copy-${randomUUID().slice(0, 6)}`;
    const slugConflict = await this.prisma.widget.findFirst({
      where: { workspaceId: tenant.workspaceId, slug: baseSlug },
    });
    if (slugConflict) {
      throw new ConflictException({
        code: "WIDGET_SLUG_TAKEN",
        message: "A widget with this slug already exists in the workspace",
      });
    }

    const newId = randomUUID();
    const config = toRecord(source.config);
    const checksum = computeConfigChecksum(config);

    await this.prisma.$transaction(async (tx) => {
      await tx.widget.create({
        data: {
          id: newId,
          workspaceId: tenant.workspaceId,
          createdByUserId: tenant.userId,
          name: newName,
          slug: baseSlug,
          templateId: source.templateId,
          templateVersion: source.templateVersion,
          status: "draft",
          config: config as Prisma.InputJsonValue,
          revision: 1,
        },
      });

      await tx.widgetVersion.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          widgetId: newId,
          versionNumber: 1,
          status: "draft",
          checksum,
          config: config as Prisma.InputJsonValue,
          createdByUserId: tenant.userId,
        },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.duplicated",
          entityType: "widget",
          entityId: newId,
          summary: `Duplicated "${source.name}" as "${newName}"`,
          metadata: { sourceWidgetId: source.id, slug: baseSlug },
        },
      });
    });

    return this.getWidget(tenant, newId);
  }

  async renameWidget(
    tenant: TenantContext,
    widgetId: string,
    input: RenameWidgetInput,
    ifMatchHeader: string | undefined,
  ): Promise<WidgetDetailDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const updated = await this.prisma.widget.updateMany({
      where: {
        id: widgetId,
        workspaceId: tenant.workspaceId,
        revision: expectedRevision,
      },
      data: {
        name: input.name,
        revision: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      throw new ConflictException({
        code: "REVISION_CONFLICT",
        message: "Widget was modified concurrently",
      });
    }

    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        actorUserId: tenant.userId,
        action: "widget.renamed",
        entityType: "widget",
        entityId: widgetId,
        summary: `Renamed widget to "${input.name}"`,
        metadata: { previousName: existing.name },
      },
    });

    return this.getWidget(tenant, widgetId);
  }

  async archiveWidget(
    tenant: TenantContext,
    widgetId: string,
    ifMatch?: string,
  ): Promise<WidgetDetailDto> {
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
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
          revision: ifMatch ? parseIfMatchRevision(ifMatch) : existing.revision,
          deletedAt: null,
        },
        data: { status: "archived", revision: { increment: 1 } },
      });
      if (!updated.count)
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Tool changed. Reload before archiving.",
        });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.archived",
          entityType: "widget",
          entityId: widgetId,
          summary: `Archived widget "${existing.name}"`,
          metadata: {},
        },
      });
    });

    return this.getWidget(tenant, widgetId);
  }

  async restoreWidget(
    tenant: TenantContext,
    widgetId: string,
    ifMatch?: string,
  ): Promise<WidgetDetailDto> {
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId },
    });
    if (!existing) {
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
          revision: ifMatch ? parseIfMatchRevision(ifMatch) : existing.revision,
        },
        data: { status: "draft", deletedAt: null, revision: { increment: 1 } },
      });
      if (!updated.count)
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Tool changed. Reload before restoring.",
        });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.restored",
          entityType: "widget",
          entityId: widgetId,
          summary: `Restored widget "${existing.name}"`,
          metadata: {},
        },
      });
    });

    return this.getWidget(tenant, widgetId);
  }

  async softDeleteWidget(
    tenant: TenantContext,
    widgetId: string,
    ifMatch?: string,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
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
          revision: ifMatch ? parseIfMatchRevision(ifMatch) : existing.revision,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
          status: "archived",
          revision: { increment: 1 },
        },
      });
      if (!updated.count)
        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: "Tool changed. Reload before deleting.",
        });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.deleted",
          entityType: "widget",
          entityId: widgetId,
          summary: `Deleted widget "${existing.name}"`,
          metadata: {},
        },
      });
    });

    return { deleted: true, id: widgetId };
  }

  async listFavoriteTemplates(
    tenant: TenantContext,
  ): Promise<TemplateSummaryDto[]> {
    const favorites = await this.prisma.templateFavorite.findMany({
      where: { workspaceId: tenant.workspaceId, userId: tenant.userId },
    });
    const favIds = new Set(favorites.map((f) => f.templateId));
    const disabled = await unavailableTemplates(this.prisma);
    return listSystemTemplates().filter(
      (t) => favIds.has(t.id) && !disabled.has(t.id),
    );
  }

  async addFavoriteTemplate(
    tenant: TenantContext,
    templateId: string,
  ): Promise<{ templateId: string; favorited: true }> {
    await assertTemplateAvailable(this.prisma, templateId);
    if (!findSystemTemplate(templateId)) {
      throw new NotFoundException({
        code: "TEMPLATE_NOT_FOUND",
        message: "Template not found",
      });
    }

    await this.prisma.templateFavorite.upsert({
      where: {
        workspaceId_userId_templateId: {
          workspaceId: tenant.workspaceId,
          userId: tenant.userId,
          templateId,
        },
      },
      create: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        userId: tenant.userId,
        templateId,
      },
      update: {},
    });

    return { templateId, favorited: true };
  }

  async removeFavoriteTemplate(
    tenant: TenantContext,
    templateId: string,
  ): Promise<{ templateId: string; favorited: false }> {
    await this.prisma.templateFavorite.deleteMany({
      where: {
        workspaceId: tenant.workspaceId,
        userId: tenant.userId,
        templateId,
      },
    });
    return { templateId, favorited: false };
  }

  async saveDraft(
    tenant: TenantContext,
    widgetId: string,
    config: UniversalWidgetConfig,
    ifMatchHeader: string | undefined,
  ): Promise<WidgetDetailDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const updated = await this.prisma.widget.updateMany({
      where: {
        id: widgetId,
        workspaceId: tenant.workspaceId,
        revision: expectedRevision,
      },
      data: {
        config: config as unknown as Prisma.InputJsonValue,
        profileBindings: preserveManualOverrides(
          existing.config,
          config,
          existing.profileBindings,
        ) as Prisma.InputJsonValue,
        revision: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      throw new ConflictException({
        code: "REVISION_CONFLICT",
        message: "Widget draft was modified concurrently",
      });
    }

    return this.getWidget(tenant, widgetId);
  }

  async createCheckpoint(
    tenant: TenantContext,
    widgetId: string,
  ): Promise<WidgetVersionDto> {
    return this.prisma.$transaction(async (tx) => {
      // Lock the widget before allocating a version number or reading its config.
      await tx.widget.updateMany({
        where: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          deletedAt: null,
        },
        data: { updatedAt: new Date() },
      });
      const existing = await tx.widget.findFirst({
        where: {
          id: widgetId,
          workspaceId: tenant.workspaceId,
          deletedAt: null,
        },
      });
      if (!existing) {
        throw new NotFoundException({
          code: "WIDGET_NOT_FOUND",
          message: "Widget not found",
        });
      }

      const versions = await tx.widgetVersion.findMany({
        where: { workspaceId: tenant.workspaceId, widgetId },
        orderBy: [{ versionNumber: "desc" }],
      });
      const nextVersionNumber = (versions[0]?.versionNumber ?? 0) + 1;
      const config = toRecord(existing.config);
      const checksum = computeConfigChecksum(config);
      const versionId = randomUUID();

      const created = await tx.widgetVersion.create({
        data: {
          id: versionId,
          workspaceId: tenant.workspaceId,
          widgetId,
          versionNumber: nextVersionNumber,
          status: "draft",
          checksum,
          config: config as Prisma.InputJsonValue,
          createdByUserId: tenant.userId,
        },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "widget.checkpoint_created",
          entityType: "widget_version",
          entityId: created.id,
          summary: `Saved version v${nextVersionNumber} for "${existing.name}"`,
          metadata: { widgetId, versionNumber: nextVersionNumber, checksum },
        },
      });

      return {
        id: created.id,
        widgetId: created.widgetId,
        versionNumber: created.versionNumber,
        status: created.status,
        checksum: created.checksum,
        config: customerConfig(toRecord(created.config)),
        createdByUserId: created.createdByUserId,
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  async restoreCheckpoint(
    tenant: TenantContext,
    widgetId: string,
    versionNumber: number,
    ifMatchHeader: string | undefined,
  ): Promise<WidgetDetailDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const versions = await this.prisma.widgetVersion.findMany({
      where: { workspaceId: tenant.workspaceId, widgetId },
      orderBy: [{ versionNumber: "desc" }],
    });
    const target = versions.find((v) => v.versionNumber === versionNumber);
    if (!target) {
      throw new NotFoundException({
        code: "WIDGET_VERSION_NOT_FOUND",
        message: "Widget checkpoint version not found",
      });
    }

    const updated = await this.prisma.widget.updateMany({
      where: {
        id: widgetId,
        workspaceId: tenant.workspaceId,
        revision: expectedRevision,
      },
      data: {
        config: target.config as Prisma.InputJsonValue,
        revision: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      throw new ConflictException({
        code: "REVISION_CONFLICT",
        message: "Widget draft was modified concurrently",
      });
    }

    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        actorUserId: tenant.userId,
        action: "widget.checkpoint_restored",
        entityType: "widget",
        entityId: widgetId,
        summary: `Restored "${existing.name}" to checkpoint v${versionNumber}`,
        metadata: { versionNumber },
      },
    });

    return this.getWidget(tenant, widgetId);
  }

  async simulateWidget(
    tenant: TenantContext,
    widgetId: string,
    input: SimulateWidgetInput,
  ): Promise<SampleSimulationDto> {
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }

    const config = input.configOverride
      ? { ...toRecord(existing.config), ...input.configOverride }
      : toRecord(existing.config);

    // Strictly side-effect-free: no writes to leads, analytics_events, workspace_events, or billing.
    try {
      return evaluateSampleWidget(config, input.inputs, input.acceptedAddonIds);
    } catch (err) {
      if (err instanceof RulesEngineError) {
        throw new BadRequestException({
          code: err.code,
          message: err.message,
        });
      }
      throw err;
    }
  }

  async validateWidgetRules(
    tenant: TenantContext,
    widgetId: string,
    configOverride?: Record<string, unknown>,
  ): Promise<ValidateRulesResponseDto> {
    const existing = await this.prisma.widget.findFirst({
      where: { id: widgetId, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: "WIDGET_NOT_FOUND",
        message: "Widget not found",
      });
    }
    const config = configOverride
      ? { ...toRecord(existing.config), ...configOverride }
      : toRecord(existing.config);

    return validateWidgetRulesConfig(config as unknown as RulesWidgetConfig);
  }
}
