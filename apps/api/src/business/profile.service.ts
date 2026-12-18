import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import {
  WorkspacesService,
  parseIfMatchRevision,
} from "../workspaces/workspaces.service";
import { WidgetsService } from "../widgets/widgets.service";
import { UniversalWidgetConfigSchema } from "../widgets/universal-widget.schema";
import { validateWidgetRulesConfig } from "../rules/rules-engine";
import type { TenantContext } from "../tenancy/tenant-context";
import {
  BindingInput,
  metadataOf,
  record,
  resolveBusinessFacts,
} from "./facts";
@Injectable()
export class BusinessProfileService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(WorkspacesService) private readonly workspaces: WorkspacesService,
    @Inject(WidgetsService) private readonly widgets: WidgetsService,
  ) {}
  async history(tenant: TenantContext, cursor?: number) {
    const rows = await this.prisma.businessProfileVersion.findMany({
      where: {
        workspaceId: tenant.workspaceId,
        ...(cursor ? { revision: { lt: cursor } } : {}),
      },
      orderBy: { revision: "desc" },
      take: 21,
    });
    return {
      items: rows.slice(0, 20),
      nextCursor: rows.length > 20 ? (rows[19]?.revision ?? null) : null,
    };
  }
  private async widget(tenant: TenantContext, id: string) {
    const widget = await this.prisma.widget.findFirst({
      where: { id, workspaceId: tenant.workspaceId, deletedAt: null },
    });
    if (!widget) throw new NotFoundException("Tool not found");
    if (!UniversalWidgetConfigSchema.safeParse(widget.config).success)
      throw new BadRequestException(
        "Review this saved tool in the builder before linking business facts",
      );
    return widget;
  }
  async bindings(tenant: TenantContext, id: string) {
    const widget = await this.widget(tenant, id),
      profile = await this.workspaces.getBusinessProfile(tenant);
    return {
      widgetId: id,
      name: widget.name,
      revision: widget.revision,
      profileRevision: profile.revision,
      ...resolveBusinessFacts(
        record(widget.config),
        widget.templateId,
        profile.profile,
        widget.profileBindings,
      ),
    };
  }
  async saveBindings(
    tenant: TenantContext,
    id: string,
    input: z.infer<typeof BindingInput>,
    header: string | undefined,
    profileRevision?: number,
  ) {
    const revision = parseIfMatchRevision(header);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM business_profiles WHERE workspace_id=${tenant.workspaceId}::uuid FOR SHARE`,
      );
      const widget = await this.widget(tenant, id),
        profile = await this.workspaces.getBusinessProfile(tenant);
      if (profileRevision !== undefined && profile.revision !== profileRevision)
        throw new ConflictException(
          "The business profile changed. Refresh its proposed impacts.",
        );
      const result = resolveBusinessFacts(
        record(widget.config),
        widget.templateId,
        profile.profile,
        { ...input, appliedVersions: {} },
      );
      if (!validateWidgetRulesConfig(result.config).valid)
        throw new BadRequestException(
          "Linked facts produce invalid rules. Review this draft first.",
        );
      const updated = await tx.widget.updateMany({
        where: { id, workspaceId: tenant.workspaceId, revision },
        data: {
          config: result.config as Prisma.InputJsonValue,
          profileBindings: result.metadata as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });
      if (!updated.count)
        throw new ConflictException(
          "This draft changed. Reload before saving its business facts.",
        );
      await this.widgets.createCheckpoint(tenant, id);
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "profile.bindings_updated",
          entityType: "widget",
          entityId: id,
          summary: "Reviewed business facts applied to a private draft",
          metadata: { profileRevision: profile.revision },
        },
      });
      return this.bindings(tenant, id);
    });
  }
  async impacts(tenant: TenantContext, cursor?: string) {
    const profile = await this.workspaces.getBusinessProfile(tenant);
    const where = { workspaceId: tenant.workspaceId, deletedAt: null };
    if (
      cursor &&
      !(await this.prisma.widget.findFirst({ where: { ...where, id: cursor } }))
    )
      throw new BadRequestException("Return to the first impact page");
    const rows = await this.prisma.widget.findMany({
      where,
      orderBy: { id: "asc" },
      take: 26,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const items = rows.slice(0, 25).flatMap<{
      widgetId: string;
      name: string;
      revision: number;
      changes: ReturnType<typeof resolveBusinessFacts>["diff"];
      error: string | null;
    }>((widget) => {
      const metadata = metadataOf(widget.profileBindings);
      if (!Object.keys(metadata.bindings).length) return [];
      try {
        const result = resolveBusinessFacts(
          record(widget.config),
          widget.templateId,
          profile.profile,
          metadata,
        );
        const changed =
          result.diff.length ||
          JSON.stringify(metadata.appliedVersions) !==
            JSON.stringify(result.metadata.appliedVersions);
        return changed
          ? [
              {
                widgetId: widget.id,
                name: widget.name,
                revision: widget.revision,
                changes: result.diff,
                error: null,
              },
            ]
          : [];
      } catch {
        return [
          {
            widgetId: widget.id,
            name: widget.name,
            revision: widget.revision,
            changes: [],
            error:
              "Review incompatible fact values in the tool binding settings.",
          },
        ];
      }
    });
    return {
      profileRevision: profile.revision,
      items,
      nextCursor: rows.length > 25 ? (rows[24]?.id ?? null) : null,
    };
  }
  async apply(
    tenant: TenantContext,
    id: string,
    profileRevision: number,
    header: string | undefined,
  ) {
    const profile = await this.workspaces.getBusinessProfile(tenant);
    if (profile.revision !== profileRevision)
      throw new ConflictException(
        "The business profile changed. Refresh its proposed impacts.",
      );
    const widget = await this.widget(tenant, id),
      metadata = metadataOf(widget.profileBindings);
    return this.saveBindings(
      tenant,
      id,
      { bindings: metadata.bindings, overrides: metadata.overrides },
      header,
      profileRevision,
    );
  }
}
