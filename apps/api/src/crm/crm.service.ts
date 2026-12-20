import { eventDimensions } from "../common/widget-analytics";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import type { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";
import {
  LeadQuery,
  LeadPatch,
  AnalyticsQuery,
  EventInput,
  csvCell,
} from "./contracts";
@Injectable()
export class CrmService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private where(
    tenant: TenantContext,
    query: z.infer<typeof LeadQuery>,
  ): Prisma.LeadWhereInput {
    return {
      workspaceId: tenant.workspaceId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.widgetId ? { widgetId: query.widgetId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { contact: { contains: query.q, mode: "insensitive" } },
              { receiptCode: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.followUp === "overdue"
        ? {
            followUpAt: { lt: new Date() },
            AND: [{ status: { notIn: ["won", "archived"] } }],
          }
        : query.followUp === "scheduled"
          ? { followUpAt: { not: null } }
          : {}),
    };
  }
  async list(tenant: TenantContext, query: z.infer<typeof LeadQuery>) {
    const where = this.where(tenant, query);
    if (
      query.cursor &&
      !(await this.prisma.lead.findFirst({
        where: { AND: [where, { id: query.cursor }] },
      }))
    )
      throw new BadRequestException(
        "This page is no longer available. Return to the first page.",
      );
    const rows = await this.prisma.lead.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    return {
      permissions: { canExport: ["owner", "admin"].includes(tenant.role) },
      items: rows.slice(0, query.limit),
      nextCursor:
        rows.length > query.limit ? (rows[query.limit - 1]?.id ?? null) : null,
    };
  }
  async detail(tenant: TenantContext, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, workspaceId: tenant.workspaceId },
    });
    if (!lead) throw new NotFoundException("Lead not found");
    const notes = await this.prisma.leadNote.findMany({
      where: { leadId: id, workspaceId: tenant.workspaceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    });
    const phone = lead.contact.replace(/[\s()-]/g, "");
    const whatsappUrl =
      /^\+?[1-9]\d{6,14}$/.test(phone) && !lead.anonymizedAt && !lead.outcome
        ? "https://wa.me/" +
          phone.replace(/^\+/, "") +
          "?text=" +
          encodeURIComponent(
            "Following up on quote " +
              (lead.receiptCode ?? "") +
              " (" +
              lead.currency +
              " " +
              lead.quoteTotal +
              ").",
          )
        : null;
    const snapshot =
      lead.versionId && !lead.anonymizedAt
        ? await this.prisma.widgetVersion.findFirst({
            where: {
              workspaceId: tenant.workspaceId,
              widgetId: lead.widgetId,
              id: lead.versionId,
            },
            select: { versionNumber: true, config: true },
          })
        : null;
    const config = snapshot?.config;
    const fields =
      config && typeof config === "object" && !Array.isArray(config)
        ? config.fields
        : null;
    const displayAnswers: Record<string, string> = Object.create(null);
    const answers = lead.inputs;
    const answerLabels: Record<string, string> = Object.create(null);
    if (Array.isArray(fields))
      for (const field of fields) {
        if (
          field &&
          typeof field === "object" &&
          !Array.isArray(field) &&
          typeof field.id === "string" &&
          typeof field.label === "string"
        ) {
          answerLabels[field.id] = field.label;
          if (
            !Array.isArray(field.options) ||
            !answers ||
            typeof answers !== "object" ||
            Array.isArray(answers) ||
            !Object.hasOwn(answers, field.id)
          )
            continue;
          const labels = new Map<string, string>();
          for (const item of field.options)
            if (
              item &&
              typeof item === "object" &&
              !Array.isArray(item) &&
              typeof item.value === "string" &&
              typeof item.label === "string"
            )
              labels.set(item.value, item.label);
          const value = answers[field.id];
          displayAnswers[field.id] =
            (Array.isArray(value) ? value : [value])
              .map((answer) => labels.get(String(answer)) ?? String(answer))
              .join(", ") || "None";
        }
      }
    return {
      ...lead,
      versionNumber: snapshot?.versionNumber ?? null,
      answerLabels,
      displayAnswers,
      customerNote: lead.notes,
      notes,
      whatsappUrl,
    };
  }
  async update(
    tenant: TenantContext,
    id: string,
    input: z.infer<typeof LeadPatch>,
    header: string | undefined,
  ) {
    const revision = parseIfMatchRevision(header);
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.lead.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision,
          anonymizedAt: null,
        },
        data: {
          ...(input.status ? { status: input.status } : {}),
          ...(input.followUpAt !== undefined
            ? {
                followUpAt: input.followUpAt
                  ? new Date(input.followUpAt)
                  : null,
              }
            : {}),
          revision: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException(
          "This lead changed or is no longer editable. Reload its saved state.",
        );
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "lead.updated",
          entityType: "lead",
          entityId: id,
          summary: "Updated lead workflow",
          metadata: { status: input.status ?? null },
        },
      });
      return this.detail(tenant, id);
    });
  }
  async addNote(tenant: TenantContext, id: string, body: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.lead.updateMany({
        where: { id, workspaceId: tenant.workspaceId, anonymizedAt: null },
        data: { updatedAt: new Date() },
      });
      const lead = await tx.lead.findFirst({
        where: { id, workspaceId: tenant.workspaceId, anonymizedAt: null },
      });
      if (!lead) throw new NotFoundException("Lead not found");
      const count = await tx.leadNote.count({
        where: { workspaceId: tenant.workspaceId, leadId: id },
      });
      if (count >= 100)
        throw new BadRequestException(
          "This lead has reached its 100-note limit",
        );
      const note = await tx.leadNote.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          leadId: id,
          actorUserId: tenant.userId,
          body,
        },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "lead.note_added",
          entityType: "lead",
          entityId: id,
          summary: "Added a private lead note",
        },
      });
      return note;
    });
  }
  async anonymize(
    tenant: TenantContext,
    id: string,
    header: string | undefined,
  ) {
    const revision = parseIfMatchRevision(header);
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.lead.updateMany({
        where: { id, workspaceId: tenant.workspaceId, revision },
        data: {
          name: "Deleted customer",
          contact: "",
          notes: null,
          inputs: {},
          breakdown: [],
          status: "archived",
          followUpAt: null,
          anonymizedAt: new Date(),
          revision: { increment: 1 },
        },
      });
      if (!changed.count)
        throw new ConflictException(
          "This lead changed. Reload before deleting personal information.",
        );
      await tx.workspaceEvent.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          entityType: "lead",
          entityId: id,
        },
        data: {
          summary: "Lead activity / personal information removed",
          metadata: {},
        },
      });
      await tx.leadNote.deleteMany({
        where: { leadId: id, workspaceId: tenant.workspaceId },
      });
      await tx.notificationOutbox.deleteMany({
        where: { leadId: id, workspaceId: tenant.workspaceId },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "lead.anonymized",
          entityType: "lead",
          entityId: id,
          summary: "Deleted lead personal information",
        },
      });
      return { id, anonymized: true };
    });
  }
  async export(tenant: TenantContext, query: z.infer<typeof LeadQuery>) {
    const leads = await this.prisma.lead.findMany({
      where: this.where(tenant, query),
      take: 5001,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (leads.length > 5000)
      throw new BadRequestException(
        "Narrow your filters to export at most 5000 leads",
      );
    await this.prisma.workspaceEvent.create({
      data: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        actorUserId: tenant.userId,
        action: "lead.exported",
        entityType: "lead",
        summary: "Exported leads CSV",
        metadata: { count: leads.length },
      },
    });
    const tools = await this.prisma.widget.findMany({
      where: {
        workspaceId: tenant.workspaceId,
        id: { in: [...new Set(leads.map((lead) => lead.widgetId))] },
      },
      select: { id: true, name: true },
    });
    const names = new Map(tools.map((t) => [t.id, t.name]));
    return [
      [
        "Receipt",
        "Name",
        "Contact",
        "Status",
        "Total",
        "Currency",
        "Created",
        "Follow-up",
        "Tool",
        "Tool ID",
        "Outcome",
        "Price breakdown",
        "Accepted extras",
      ],
      ...leads.map((lead) => [
        lead.receiptCode,
        lead.name,
        lead.contact,
        lead.status,
        lead.outcome ? "" : lead.quoteTotal,
        lead.outcome ? "" : lead.currency,
        lead.createdAt.toISOString(),
        lead.followUpAt?.toISOString() ?? "",
        names.get(lead.widgetId) ?? "Unavailable",
        lead.widgetId,
        lead.outcome ?? "",
        JSON.stringify(lead.breakdown),
        JSON.stringify(lead.acceptedAddonIds),
      ]),
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
  }
  async tools(tenant: TenantContext, cursor?: string) {
    const limit = 100;
    const rows = await this.prisma.widget.findMany({
      where: {
        workspaceId: tenant.workspaceId,
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      select: { id: true, name: true, status: true, deletedAt: true },
      orderBy: { id: "asc" },
      take: limit + 1,
    });
    const items = rows
      .slice(0, limit)
      .map(({ id, name, status, deletedAt }) => ({
        id,
        name,
        status: deletedAt ? "deleted" : status,
      }));
    return {
      items,
      nextCursor: rows.length > limit ? (items[limit - 1]?.id ?? null) : null,
    };
  }
  async analytics(
    tenant: TenantContext,
    query: z.infer<typeof AnalyticsQuery>,
  ) {
    const from = new Date();
    from.setUTCHours(0, 0, 0, 0);
    from.setUTCDate(from.getUTCDate() - query.days + 1);
    const where = {
      workspaceId: tenant.workspaceId,
      createdAt: { gte: from },
      ...(query.widgetId ? { widgetId: query.widgetId } : {}),
    };
    const totals = await this.prisma.analyticsEvent.groupBy({
      by: ["widgetId", "eventType"],
      where,
      _count: { _all: true },
    });
    const sources = await this.prisma.analyticsEvent.groupBy({
      by: ["source", "eventType"],
      where,
      _count: { _all: true },
    });
    const devices = await this.prisma.analyticsEvent.groupBy({
      by: ["device", "eventType"],
      where,
      _count: { _all: true },
    });
    const countries = await this.prisma.analyticsEvent.groupBy({
      by: ["country", "eventType"],
      where,
      _count: { _all: true },
    });
    const daily = await this.prisma.$transaction((tx) =>
      tx.$queryRaw<{ day: Date; eventType: string; count: bigint }[]>(
        Prisma.sql`SELECT date_trunc('day',created_at AT TIME ZONE 'UTC') AS day,event_type::text AS "eventType",count(*) AS count FROM analytics_events WHERE workspace_id=${tenant.workspaceId}::uuid AND created_at>=${from} ${query.widgetId ? Prisma.sql`AND widget_id=${query.widgetId}::uuid` : Prisma.empty} GROUP BY 1,2 ORDER BY 1,2`,
      ),
    );
    const counts: Record<string, number> = {};
    const byTool: Record<string, Record<string, number>> = {};
    for (const row of totals) {
      const total = row._count._all;
      counts[row.eventType] = (counts[row.eventType] ?? 0) + total;
      const stats = (byTool[row.widgetId] ??= {});
      stats[row.eventType] = total;
    }
    const starts = counts.start ?? 0,
      submits = counts.submit ?? 0;
    return {
      from: from.toISOString(),
      days: query.days,
      totals: counts,
      byTool,
      conversion: starts ? Math.min(100, (submits / starts) * 100) : null,
      abandoned: Math.max(0, starts - submits),
      sources,
      devices,
      countries,
      daily: daily.map((row) => ({ ...row, count: Number(row.count) })),
      geoNotice:
        "Countries use verified edge data. Local, older or unverified visits may have no country.",
    };
  }
  async ingest(slug: string, input: z.infer<typeof EventInput>) {
    const widget = await this.prisma.widget.findFirst({
      where: { slug, status: "published", deletedAt: null },
    });
    if (!widget?.publishedVersionId)
      throw new NotFoundException("Published tool not found");
    const version = await this.prisma.widgetVersion.findFirst({
      where: { id: widget.publishedVersionId },
    });
    if (!version || version.checksum !== input.versionChecksum)
      throw new ConflictException(
        "Reload the current published tool before recording events",
      );
    const sessionKey = createHash("sha256")
      .update(widget.id + ":" + input.sessionId)
      .digest("hex");
    const result = await this.prisma.analyticsEvent.createMany({
      data: [
        {
          id: randomUUID(),
          workspaceId: widget.workspaceId,
          widgetId: widget.id,
          eventType: input.eventType,
          clientEventId: input.eventId,
          sessionKey,
          ...eventDimensions(slug, input),
        },
      ],
      skipDuplicates: true,
    });
    return { recorded: result.count === 1, duplicate: result.count === 0 };
  }
}
