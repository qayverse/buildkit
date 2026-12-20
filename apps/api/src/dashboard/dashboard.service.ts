import { reportingStart, submissionsPerView } from "../common/conversion";
import { EntitlementsService } from "../billing/entitlements.service";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  type ActivityQueryInput,
  type OverviewQueryInput,
  type PageDto,
  type SearchQueryInput,
  UuidSchema,
  type WorkspaceActivityItemDto,
  type WorkspaceOverviewDto,
  type WorkspaceSearchResultDto,
  type WorkspaceUsageSummaryDto,
} from "../common/contracts";
import { listSystemTemplates } from "../discovery/template-catalogue";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";

interface ActivityCursorPayload {
  createdAt: string;
  id: string;
}

function encodeActivityCursor(payload: ActivityCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeActivityCursor(raw: string): { createdAt: Date; id: string } {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as Partial<ActivityCursorPayload>;
    if (
      typeof parsed.createdAt !== "string" ||
      typeof parsed.id !== "string" ||
      !UuidSchema.safeParse(parsed.id).success
    ) {
      throw new Error("Invalid cursor");
    }
    const createdAt = new Date(parsed.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new Error("Invalid date");
    }
    return { createdAt, id: parsed.id };
  } catch {
    throw new BadRequestException({
      code: "INVALID_CURSOR",
      message: "Activity pagination cursor is invalid",
    });
  }
}

function computeChangePercent(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

@Injectable()
export class DashboardService {
  constructor(
    @Inject(EntitlementsService)
    private readonly entitlements: EntitlementsService,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}
  private async countLeads(
    tenant: TenantContext,
    args: {
      where: {
        workspaceId: string;
        widgetId?: string;
        createdAt?: { gte?: Date; lt?: Date };
      };
    },
  ): Promise<number> {
    if (tenant.role !== "analyst") return this.prisma.lead.count(args);
    const rows = await this.prisma.$transaction((tx) =>
      tx.$queryRaw<{ count: bigint }[]>(
        Prisma.sql`SELECT buildkit_private.lead_count(${tenant.workspaceId}::uuid,${args.where.createdAt?.gte ?? null}::timestamptz,${args.where.createdAt?.lt ?? null}::timestamptz,${args.where.widgetId ?? null}::uuid) AS count`,
      ),
    );
    return Number(rows[0]?.count ?? 0);
  }

  async getOverview(
    tenant: TenantContext,
    query: OverviewQueryInput,
  ): Promise<WorkspaceOverviewDto> {
    const now = new Date();
    const currentStart = reportingStart(query.days, now);
    const previousStart = reportingStart(query.days * 2, now);

    const [
      draftWidgets,
      publishedWidgets,
      archivedWidgets,
      activeDiscoverySessions,
      recentWidgets,
      profile,
      currentViews,
      previousViews,
      currentSubmits,
      previousSubmits,
      currentLeads,
      previousLeads,
      totalSessions,
    ] = await Promise.all([
      this.prisma.widget.count({
        where: {
          workspaceId: tenant.workspaceId,
          status: "draft",
          deletedAt: null,
        },
      }),
      this.prisma.widget.count({
        where: {
          workspaceId: tenant.workspaceId,
          status: "published",
          deletedAt: null,
        },
      }),
      this.prisma.widget.count({
        where: {
          workspaceId: tenant.workspaceId,
          status: "archived",
          deletedAt: null,
        },
      }),
      this.prisma.discoverySession.count({
        where: {
          workspaceId: tenant.workspaceId,
          status: "in_progress",
          expiresAt: { gt: now },
        },
      }),
      this.prisma.widget.findMany({
        where: { workspaceId: tenant.workspaceId, deletedAt: null },
        orderBy: [{ updatedAt: "desc" }],
        take: 4,
      }),
      this.prisma.businessProfile.findUnique({
        where: { workspaceId: tenant.workspaceId },
      }),
      this.prisma.analyticsEvent.count({
        where: {
          workspaceId: tenant.workspaceId,
          eventType: "view",
          createdAt: { gte: currentStart },
        },
      }),
      this.prisma.analyticsEvent.count({
        where: {
          workspaceId: tenant.workspaceId,
          eventType: "view",
          createdAt: { gte: previousStart, lt: currentStart },
        },
      }),
      this.prisma.analyticsEvent.count({
        where: {
          workspaceId: tenant.workspaceId,
          eventType: "submit",
          createdAt: { gte: currentStart },
        },
      }),
      this.prisma.analyticsEvent.count({
        where: {
          workspaceId: tenant.workspaceId,
          eventType: "submit",
          createdAt: { gte: previousStart, lt: currentStart },
        },
      }),
      this.countLeads(tenant, {
        where: {
          workspaceId: tenant.workspaceId,
          createdAt: { gte: currentStart },
        },
      }),
      this.countLeads(tenant, {
        where: {
          workspaceId: tenant.workspaceId,
          createdAt: { gte: previousStart, lt: currentStart },
        },
      }),
      this.prisma.discoverySession.count({
        where: { workspaceId: tenant.workspaceId },
      }),
    ]);

    const recentTools = await Promise.all(
      recentWidgets.map(async (widget) => {
        const [views, leads] = await Promise.all([
          this.prisma.analyticsEvent.count({
            where: {
              workspaceId: tenant.workspaceId,
              widgetId: widget.id,
              eventType: "view",
              createdAt: { gte: currentStart },
            },
          }),
          this.countLeads(tenant, {
            where: {
              workspaceId: tenant.workspaceId,
              widgetId: widget.id,
              createdAt: { gte: currentStart },
            },
          }),
        ]);

        return {
          id: widget.id,
          name: widget.name,
          slug: widget.slug,
          templateId: widget.templateId,
          status: widget.status,
          views,
          leads,
          updatedAt: widget.updatedAt.toISOString(),
        };
      }),
    );

    const totalWidgets = draftWidgets + publishedWidgets + archivedWidgets;
    const profileConfigured = Boolean(
      profile &&
      (profile.industryId || profile.countryCode || profile.revision > 1),
    );
    const steps = [
      {
        id: "business_profile" as const,
        label: "Set up your business profile",
        completed: profileConfigured,
      },
      {
        id: "choose_template" as const,
        label: "Choose a template",
        completed: totalSessions > 0 || totalWidgets > 0,
      },
      {
        id: "save_draft" as const,
        label: "Save your first tool draft",
        completed: totalWidgets > 0,
      },
      {
        id: "publish_widget" as const,
        label: "Publish a tool for customers",
        completed: publishedWidgets > 0,
      },
    ];

    return {
      periodDays: query.days,
      counts: {
        totalWidgets,
        draftWidgets,
        publishedWidgets,
        archivedWidgets,
        activeDiscoverySessions,
      },
      metrics: {
        views: {
          current: currentViews,
          previous: previousViews,
          changePercent: computeChangePercent(currentViews, previousViews),
        },
        leads: {
          current: currentLeads,
          previous: previousLeads,
          changePercent: computeChangePercent(currentLeads, previousLeads),
        },
        conversionRate: {
          currentPercent: submissionsPerView(currentSubmits, currentViews),
          previousPercent: submissionsPerView(previousSubmits, previousViews),
        },
      },
      recentTools,
      gettingStarted: {
        completedCount: steps.filter((s) => s.completed).length,
        totalCount: steps.length,
        steps,
      },
    };
  }

  async getActivityFeed(
    tenant: TenantContext,
    query: ActivityQueryInput,
  ): Promise<PageDto<WorkspaceActivityItemDto>> {
    const cursor = query.cursor ? decodeActivityCursor(query.cursor) : null;
    const take = query.limit + 1;

    const where: Prisma.WorkspaceEventWhereInput = {
      workspaceId: tenant.workspaceId,
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              {
                AND: [
                  { createdAt: cursor.createdAt },
                  { id: { lt: cursor.id } },
                ],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.workspaceEvent.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        summary:
          tenant.role === "analyst" && row.action.startsWith("lead.")
            ? "Lead workflow updated"
            : row.summary,
        metadata:
          tenant.role === "analyst" && row.action.startsWith("lead.")
            ? {}
            : toRecord(row.metadata),
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor:
        hasMore && last
          ? encodeActivityCursor({
              createdAt: last.createdAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async getUsageSummary(
    tenant: TenantContext,
  ): Promise<WorkspaceUsageSummaryDto> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: tenant.workspaceId },
      select: { id: true, planTier: true },
    });

    if (!workspace) {
      throw new NotFoundException({
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found",
      });
    }

    const access = await this.entitlements.read(tenant.workspaceId);
    const planTier = access.planId;
    const quota = {
      widgets: access.limits.widgets,
      aiCredits: access.limits.aiCredits,
      submissions: access.limits.leads,
    };

    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [draftCount, publishedCount, submissionsUsed, aiAgg] =
      await Promise.all([
        this.prisma.widget.count({
          where: {
            workspaceId: tenant.workspaceId,
            status: "draft",
            deletedAt: null,
          },
        }),
        this.prisma.widget.count({
          where: {
            workspaceId: tenant.workspaceId,
            status: "published",
            deletedAt: null,
          },
        }),
        this.countLeads(tenant, {
          where: {
            workspaceId: tenant.workspaceId,
            createdAt: { gte: monthStart },
          },
        }),
        this.prisma.aiUsageEvent.aggregate({
          where: {
            workspaceId: tenant.workspaceId,
            status: "succeeded",
            createdAt: { gte: monthStart },
          },
          _sum: { creditsUsed: true },
        }),
      ]);

    const widgetsUsed = draftCount + publishedCount;
    const aiCreditsUsed = aiAgg._sum.creditsUsed ?? 0;

    return {
      planTier,
      demo: access.demo,
      brandingRemoval: access.limits.brandingRemoval,
      published: {
        used: publishedCount,
        limit: access.limits.published,
        remaining:
          access.limits.published === null
            ? null
            : Math.max(0, access.limits.published - publishedCount),
      },
      widgets: {
        used: widgetsUsed,
        limit: quota.widgets,
        remaining:
          quota.widgets === null
            ? null
            : Math.max(0, quota.widgets - widgetsUsed),
      },
      aiCredits: {
        used: aiCreditsUsed,
        limit: quota.aiCredits,
        remaining:
          quota.aiCredits === null
            ? null
            : Math.max(0, quota.aiCredits - aiCreditsUsed),
      },
      submissions: {
        used: submissionsUsed,
        limit: quota.submissions,
        remaining:
          quota.submissions === null
            ? null
            : Math.max(0, quota.submissions - submissionsUsed),
      },
    };
  }

  async searchWorkspace(
    tenant: TenantContext,
    query: SearchQueryInput,
  ): Promise<WorkspaceSearchResultDto> {
    const needle = query.q.toLowerCase();
    const [widgets, leads] = await Promise.all([
      this.prisma.widget.findMany({
        where: {
          workspaceId: tenant.workspaceId,
          deletedAt: null,
          name: { contains: query.q, mode: "insensitive" },
        },
        orderBy: [{ updatedAt: "desc" }],
        take: query.limit,
      }),
      tenant.role === "analyst"
        ? Promise.resolve([])
        : this.prisma.lead.findMany({
            where: {
              workspaceId: tenant.workspaceId,
              OR: [
                { name: { contains: query.q, mode: "insensitive" } },
                { contact: { contains: query.q, mode: "insensitive" } },
              ],
            },
            orderBy: [{ createdAt: "desc" }],
            take: query.limit,
          }),
    ]);

    const templates = listSystemTemplates()
      .filter(
        (t) =>
          t.title.toLowerCase().includes(needle) ||
          t.description.toLowerCase().includes(needle) ||
          t.industryIds.some((id) => id.includes(needle)),
      )
      .slice(0, query.limit);

    return {
      query: query.q,
      tools: widgets.map((w) => ({
        id: w.id,
        name: w.name,
        slug: w.slug,
        status: w.status,
        templateId: w.templateId,
      })),
      templates,
      leads: leads.map((l) => ({
        id: l.id,
        widgetId: l.widgetId,
        name: l.name,
        contact: l.contact,
        status: l.status,
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }
}
