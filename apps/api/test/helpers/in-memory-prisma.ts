import { localCatalogue } from "../../src/billing/local-catalogue";
import type {
  AnalyticsEventType,
  DiscoverySessionStatus,
  MembershipRole,
  MembershipStatus,
  PlanTier,
  WidgetStatus,
  WorkspaceStatus,
} from "../../src/common/contracts";

export interface UserRow {
  id: string;
  email?: string | null;
  preferences?: Record<string, unknown>;
  revision?: number;
  displayName: string | null;
  disabledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  status: WorkspaceStatus;
  planTier: PlanTier;
  deletionRequestedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MembershipRow {
  id: string;
  workspaceId: string;
  userId: string;
  role: MembershipRole;
  status: MembershipStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessProfileRow {
  id: string;
  workspaceId: string;
  legalName: string;
  industryId: string | null;
  countryCode: string | null;
  timezone: string;
  profile: Record<string, unknown>;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DiscoverySessionRow {
  id: string;
  workspaceId: string;
  createdByUserId: string;
  status: DiscoverySessionStatus;
  industryId: string | null;
  graphVersion: string;
  answers: Record<string, unknown>;
  recommendedTemplateId: string | null;
  rateCardUploadRequested: boolean;
  completedWidgetId: string | null;
  revision: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WidgetRow {
  id: string;
  workspaceId: string;
  createdByUserId: string;
  name: string;
  slug: string;
  templateId: string;
  templateVersion: string;
  status: WidgetStatus;
  publishedVersionId: string | null;
  allowedEmbedOrigins: string[];
  config: Record<string, unknown>;
  revision: number;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WidgetVersionRow {
  id: string;
  workspaceId: string;
  widgetId: string;
  versionNumber: number;
  status: string;
  checksum: string;
  config: Record<string, unknown>;
  createdByUserId: string;
  approvedByUserId: string | null;
  approvedAt: Date | null;
  publishedAt: Date | null;
  createdAt: Date;
}

export interface PreviewTokenRow {
  id: string;
  workspaceId: string;
  widgetId: string;
  versionId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdByUserId: string;
  createdAt: Date;
}

export interface ClientApprovalRequestRow {
  id: string;
  workspaceId: string;
  widgetId: string;
  versionId: string;
  versionChecksum: string;
  invitedEmail: string;
  tokenHash: string;
  status: string;
  termsVersion: string;
  acceptedByEmail: string | null;
  acceptedAt: Date | null;
  notes: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdByUserId: string;
  createdAt: Date;
}

export interface TemplateFavoriteRow {
  id: string;
  workspaceId: string;
  userId: string;
  templateId: string;
  createdAt: Date;
}

export interface WorkspaceEventRow {
  id: string;
  workspaceId: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface AnalyticsEventRow {
  id: string;
  workspaceId: string;
  widgetId: string;
  eventType: AnalyticsEventType;
  createdAt: Date;
}

export interface LeadRow {
  id: string;
  workspaceId: string;
  widgetId: string;
  versionId: string | null;
  versionChecksum: string | null;
  idempotencyKey: string | null;
  name: string;
  contact: string;
  status: string;
  inputs: Record<string, unknown>;
  quoteTotal: number;
  currency: string;
  locale: string;
  breakdown: unknown[];
  acceptedAddonIds: string[];
  declinedAddonIds: string[];
  consentVersion: string;
  consentedAt: Date;
  receiptCode: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface RateCardRow {
  id: string;
  workspaceId: string;
  name: string;
  sourceType: string;
  currentVersion: number;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RateCardVersionRow {
  id: string;
  workspaceId: string;
  rateCardId: string;
  versionNumber: number;
  status: string;
  sourceFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  extractedRates: unknown[];
  confidenceFlags: unknown[];
  confirmedByUserId: string | null;
  confirmedAt: Date | null;
  createdAt: Date;
}

export interface DocumentUploadJobRow {
  id: string;
  workspaceId: string;
  rateCardId: string;
  createdByUserId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  status: string;
  errorMessage: string | null;
  extractedVersionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AiUsageEventRow {
  id: string;
  workspaceId: string;
  userId: string;
  action: string;
  creditsUsed: number;
  model: string;
  status: string;
  createdAt: Date;
}

/**
 * In-memory relational store matching the PrismaService subset used by apps/api.
 * Enforces unique constraints and revision CAS so tests exercise real service,
 * guard, and controller logic without a live PostgreSQL instance.
 */
export class InMemoryPrismaService {
  readonly users = new Map<string, UserRow>();
  readonly workspaces = new Map<string, WorkspaceRow>();
  readonly memberships = new Map<string, MembershipRow>();
  readonly businessProfiles = new Map<string, BusinessProfileRow>();
  readonly discoverySessions = new Map<string, DiscoverySessionRow>();
  readonly widgets = new Map<string, WidgetRow>();
  readonly widgetVersions = new Map<string, WidgetVersionRow>();
  readonly previewTokens = new Map<string, PreviewTokenRow>();
  readonly clientApprovalRequests = new Map<string, ClientApprovalRequestRow>();
  readonly templateFavorites = new Map<string, TemplateFavoriteRow>();
  readonly workspaceEvents = new Map<string, WorkspaceEventRow>();
  readonly analyticsEvents = new Map<string, AnalyticsEventRow>();
  readonly leads = new Map<string, LeadRow>();
  readonly rateCards = new Map<string, RateCardRow>();
  readonly rateCardVersions = new Map<string, RateCardVersionRow>();
  readonly documentUploadJobs = new Map<string, DocumentUploadJobRow>();
  readonly aiUsageEvents = new Map<string, AiUsageEventRow>();

  private clockTick = 0;

  private nextTimestamp(): Date {
    this.clockTick += 10;
    return new Date(1_760_000_000_000 + this.clockTick);
  }

  async $queryRaw(
    query: { sql: string; values: unknown[] } | TemplateStringsArray,
    ...params: unknown[]
  ) {
    if (!("sql" in query)) {
      const sql = query.join("?");
      // These fixtures run serially. Lock contention requires PostgreSQL.
      if (
        sql === "SELECT 1 FROM pg_advisory_xact_lock(28417,hashtext(?))" ||
        sql === "SELECT 1 FROM pg_advisory_xact_lock(hashtext(?))"
      ) return [{ value: 1 }];
      if (
        sql.includes("FROM public.memberships m JOIN public.workspaces") &&
        sql.includes('GROUP BY e."planId"')
      ) {
        const owned = [...this.memberships.values()]
          .filter(
            (m) =>
              m.userId === params[0] &&
              m.status === "active" &&
              m.role === "owner" &&
              this.workspaces.get(m.workspaceId)?.status === "active",
          )
          .map((m) => m.workspaceId)
          .sort();
        return owned.length
          ? [{ planId: "free", count: owned.length, workspaceId: owned[0] }]
          : [];
      }
      throw Error("Unsupported in-memory tagged SQL query");
    }
    if (query.sql.includes("buildkit_private.entitlements")) {
      const id = query.values[0];
      if (typeof id !== "string" || !this.workspaces.has(id)) return [];
      const plan = localCatalogue.find((plan) => plan.id === "free");
      return plan
        ? [{ planId: plan.id, limits: plan.limits, fixture: true }]
        : [];
    }
    throw Error(
      "Unsupported in-memory SQL query; add a real-database test for new behavior",
    );
  }
  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  readonly user = {
    findUnique: async (args: {
      where: { id: string };
      select?: Record<string, boolean>;
    }): Promise<UserRow | null> => {
      return this.users.get(args.where.id) ?? null;
    },
    upsert: async (args: {
      where: { id: string };
      create: {
        id: string;
        displayName?: string | null;
        disabledAt?: Date | null;
      };
      update: Partial<UserRow>;
    }): Promise<UserRow> => {
      const existing = this.users.get(args.where.id);
      if (existing) {
        const updated: UserRow = {
          ...existing,
          ...args.update,
          updatedAt: this.nextTimestamp(),
        };
        this.users.set(updated.id, updated);
        return updated;
      }
      const now = this.nextTimestamp();
      const created: UserRow = {
        id: args.create.id,
        displayName: args.create.displayName ?? null,
        disabledAt: args.create.disabledAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.users.set(created.id, created);
      return created;
    },
  };

  readonly workspace = {
    findUnique: async (args: {
      where: { id?: string; slug?: string };
      select?: Record<string, boolean>;
    }): Promise<WorkspaceRow | null> => {
      if (args.where.id) {
        return this.workspaces.get(args.where.id) ?? null;
      }
      if (args.where.slug) {
        for (const ws of this.workspaces.values()) {
          if (ws.slug === args.where.slug) {
            return ws;
          }
        }
      }
      return null;
    },
    findMany: async (args: {
      where: {
        status?: { not?: WorkspaceStatus };
        memberships?: { some: { userId: string; status: MembershipStatus } };
        OR?: Array<{
          createdAt?: { gt: Date };
          AND?: Array<{ createdAt?: Date; id?: { gt: string } }>;
        }>;
      };
      take?: number;
    }): Promise<WorkspaceRow[]> => {
      let items = Array.from(this.workspaces.values());

      if (args.where.status?.not) {
        items = items.filter((w) => w.status !== args.where.status?.not);
      }

      if (args.where.memberships?.some) {
        const { userId, status } = args.where.memberships.some;
        const allowedWorkspaceIds = new Set(
          Array.from(this.memberships.values())
            .filter((m) => m.userId === userId && m.status === status)
            .map((m) => m.workspaceId),
        );
        items = items.filter((w) => allowedWorkspaceIds.has(w.id));
      }

      items.sort((a, b) => {
        const diff = a.createdAt.getTime() - b.createdAt.getTime();
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });

      if (args.where.OR && args.where.OR.length === 2) {
        const gtCreatedAt = args.where.OR[0]?.createdAt?.gt;
        const eqCreatedAt = args.where.OR[1]?.AND?.[0]?.createdAt;
        const gtId = args.where.OR[1]?.AND?.[1]?.id?.gt;
        if (gtCreatedAt && eqCreatedAt && gtId) {
          items = items.filter(
            (w) =>
              w.createdAt.getTime() > gtCreatedAt.getTime() ||
              (w.createdAt.getTime() === eqCreatedAt.getTime() &&
                w.id.localeCompare(gtId) > 0),
          );
        }
      }

      if (typeof args.take === "number") {
        items = items.slice(0, args.take);
      }

      return items;
    },
    updateMany: async (args: {
      where: { id: string };
      data: Partial<WorkspaceRow>;
    }) => {
      const row = this.workspaces.get(args.where.id);
      if (!row) return { count: 0 };
      this.workspaces.set(row.id, {
        ...row,
        ...args.data,
        updatedAt: this.nextTimestamp(),
      });
      return { count: 1 };
    },
    create: async (args: {
      data: {
        id: string;
        name: string;
        slug: string;
        status: WorkspaceStatus;
      };
    }): Promise<WorkspaceRow> => {
      for (const ws of this.workspaces.values()) {
        if (ws.slug === args.data.slug) {
          throw new Error("Unique constraint failed on slug");
        }
      }
      const now = this.nextTimestamp();
      const created: WorkspaceRow = {
        id: args.data.id,
        name: args.data.name,
        slug: args.data.slug,
        status: args.data.status,
        planTier: "free",
        deletionRequestedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.workspaces.set(created.id, created);
      return created;
    },
  };

  readonly membership = {
    findUnique: async (args: {
      where: { workspaceId_userId: { workspaceId: string; userId: string } };
    }): Promise<
      | (MembershipRow & { workspace: Pick<WorkspaceRow, "id" | "status"> })
      | null
    > => {
      const { workspaceId, userId } = args.where.workspaceId_userId;
      for (const m of this.memberships.values()) {
        if (m.workspaceId === workspaceId && m.userId === userId) {
          const ws = this.workspaces.get(workspaceId);
          if (!ws) return null;
          return {
            ...m,
            workspace: { id: ws.id, status: ws.status },
          };
        }
      }
      return null;
    },
    findMany: async (args: {
      where: {
        userId: string;
        status: MembershipStatus;
        workspace?: { status?: { not?: WorkspaceStatus } };
      };
    }): Promise<
      Array<
        MembershipRow & {
          workspace: Pick<WorkspaceRow, "name" | "slug" | "status">;
        }
      >
    > => {
      const results: Array<
        MembershipRow & {
          workspace: Pick<WorkspaceRow, "name" | "slug" | "status">;
        }
      > = [];

      for (const m of this.memberships.values()) {
        if (m.userId !== args.where.userId || m.status !== args.where.status) {
          continue;
        }
        const ws = this.workspaces.get(m.workspaceId);
        if (!ws) continue;
        if (
          args.where.workspace?.status?.not &&
          ws.status === args.where.workspace.status.not
        ) {
          continue;
        }
        results.push({
          ...m,
          workspace: { name: ws.name, slug: ws.slug, status: ws.status },
        });
      }

      results.sort((a, b) => {
        const diff = a.createdAt.getTime() - b.createdAt.getTime();
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });

      return results;
    },
    create: async (args: {
      data: {
        id: string;
        workspaceId: string;
        userId: string;
        role: MembershipRole;
        status: MembershipStatus;
      };
    }): Promise<MembershipRow> => {
      for (const m of this.memberships.values()) {
        if (
          m.workspaceId === args.data.workspaceId &&
          m.userId === args.data.userId
        ) {
          throw new Error("Unique constraint failed on (workspaceId, userId)");
        }
      }
      const now = this.nextTimestamp();
      const created: MembershipRow = {
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.memberships.set(created.id, created);
      return created;
    },
  };

  readonly businessProfileVersions = new Map<
    string,
    {
      id: string;
      workspaceId: string;
      revision: number;
      snapshot: unknown;
      actorUserId: string;
    }
  >();
  readonly businessProfileVersion = {
    upsert: async (args: {
      where: {
        workspaceId_revision: { workspaceId: string; revision: number };
      };
      create: {
        id: string;
        workspaceId: string;
        revision: number;
        snapshot: unknown;
        actorUserId: string;
      };
      update: object;
    }) => {
      const key =
        args.where.workspaceId_revision.workspaceId +
        ":" +
        args.where.workspaceId_revision.revision;
      const existing = this.businessProfileVersions.get(key);
      if (existing) return existing;
      this.businessProfileVersions.set(key, args.create);
      return args.create;
    },
    create: async (args: {
      data: {
        id: string;
        workspaceId: string;
        revision: number;
        snapshot: unknown;
        actorUserId: string;
      };
    }) => {
      const key = args.data.workspaceId + ":" + args.data.revision;
      if (this.businessProfileVersions.has(key))
        throw Error("Unique profile revision");
      this.businessProfileVersions.set(key, args.data);
      return args.data;
    },
  };
  readonly businessProfile = {
    findUnique: async (args: {
      where: { workspaceId: string };
    }): Promise<BusinessProfileRow | null> => {
      for (const p of this.businessProfiles.values()) {
        if (p.workspaceId === args.where.workspaceId) {
          return p;
        }
      }
      return null;
    },
    create: async (args: {
      data: {
        id: string;
        workspaceId: string;
        legalName: string;
        timezone: string;
        profile: Record<string, unknown>;
        revision: number;
      };
    }): Promise<BusinessProfileRow> => {
      for (const p of this.businessProfiles.values()) {
        if (p.workspaceId === args.data.workspaceId) {
          throw new Error("Unique constraint failed on workspaceId");
        }
      }
      const now = this.nextTimestamp();
      const created: BusinessProfileRow = {
        id: args.data.id,
        workspaceId: args.data.workspaceId,
        legalName: args.data.legalName,
        industryId: null,
        countryCode: null,
        timezone: args.data.timezone,
        profile: args.data.profile,
        revision: args.data.revision,
        createdAt: now,
        updatedAt: now,
      };
      this.businessProfiles.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { workspaceId: string; revision: number };
      data: {
        legalName: string;
        industryId: string | null;
        countryCode: string | null;
        timezone: string;
        profile: Record<string, unknown>;
        revision: { increment: number };
      };
    }): Promise<{ count: number }> => {
      for (const p of this.businessProfiles.values()) {
        if (
          p.workspaceId === args.where.workspaceId &&
          p.revision === args.where.revision
        ) {
          const updated: BusinessProfileRow = {
            ...p,
            legalName: args.data.legalName,
            industryId: args.data.industryId,
            countryCode: args.data.countryCode,
            timezone: args.data.timezone,
            profile: args.data.profile,
            revision: p.revision + args.data.revision.increment,
            updatedAt: this.nextTimestamp(),
          };
          this.businessProfiles.set(p.id, updated);
          return { count: 1 };
        }
      }
      return { count: 0 };
    },
  };

  readonly discoverySession = {
    findMany: async (args: {
      where: { workspaceId: string; status?: DiscoverySessionStatus };
      orderBy?: unknown;
      take?: number;
    }): Promise<DiscoverySessionRow[]> => {
      const rows: DiscoverySessionRow[] = [];
      for (const s of this.discoverySessions.values()) {
        if (s.workspaceId !== args.where.workspaceId) continue;
        if (args.where.status && s.status !== args.where.status) continue;
        rows.push(s);
      }
      rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
      return args.take ? rows.slice(0, args.take) : rows;
    },
    findFirst: async (args: {
      where: { id: string; workspaceId: string };
    }): Promise<DiscoverySessionRow | null> => {
      const row = this.discoverySessions.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId) return null;
      return row;
    },
    create: async (args: {
      data: Omit<DiscoverySessionRow, "createdAt" | "updatedAt">;
    }): Promise<DiscoverySessionRow> => {
      const now = this.nextTimestamp();
      const created: DiscoverySessionRow = {
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.discoverySessions.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string; revision: number };
      data: {
        status?: DiscoverySessionStatus;
        industryId?: string | null;
        answers?: Record<string, unknown>;
        recommendedTemplateId?: string | null;
        rateCardUploadRequested?: boolean;
        completedWidgetId?: string | null;
        revision: { increment: number };
      };
    }): Promise<{ count: number }> => {
      const row = this.discoverySessions.get(args.where.id);
      if (
        !row ||
        row.workspaceId !== args.where.workspaceId ||
        row.revision !== args.where.revision
      ) {
        return { count: 0 };
      }
      const updated: DiscoverySessionRow = {
        ...row,
        status: args.data.status ?? row.status,
        industryId:
          args.data.industryId !== undefined
            ? args.data.industryId
            : row.industryId,
        answers: args.data.answers ?? row.answers,
        recommendedTemplateId:
          args.data.recommendedTemplateId !== undefined
            ? args.data.recommendedTemplateId
            : row.recommendedTemplateId,
        rateCardUploadRequested:
          args.data.rateCardUploadRequested ?? row.rateCardUploadRequested,
        completedWidgetId:
          args.data.completedWidgetId !== undefined
            ? args.data.completedWidgetId
            : row.completedWidgetId,
        revision: row.revision + args.data.revision.increment,
        updatedAt: this.nextTimestamp(),
      };
      this.discoverySessions.set(row.id, updated);
      return { count: 1 };
    },
    count: async (args: {
      where: {
        workspaceId: string;
        status?: DiscoverySessionStatus;
        expiresAt?: { gt: Date };
      };
    }): Promise<number> => {
      let total = 0;
      for (const s of this.discoverySessions.values()) {
        if (s.workspaceId !== args.where.workspaceId) continue;
        if (args.where.status && s.status !== args.where.status) continue;
        if (
          args.where.expiresAt?.gt &&
          s.expiresAt.getTime() <= args.where.expiresAt.gt.getTime()
        ) {
          continue;
        }
        total += 1;
      }
      return total;
    },
  };

  readonly widget = {
    findFirst: async (args: {
      where: {
        workspaceId?: string;
        slug?: string;
        id?: string | { not: string };
        status?: WidgetStatus;
        deletedAt?: null;
      };
    }): Promise<WidgetRow | null> => {
      for (const w of this.widgets.values()) {
        if (args.where.workspaceId && w.workspaceId !== args.where.workspaceId)
          continue;
        if (args.where.slug && w.slug !== args.where.slug) continue;
        const id = args.where.id;
        if (typeof id === "string" ? w.id !== id : id?.not === w.id) continue;
        if (args.where.status && w.status !== args.where.status) continue;
        if (args.where.deletedAt === null && w.deletedAt !== null) continue;
        return w;
      }
      return null;
    },
    create: async (args: {
      data: Omit<
        WidgetRow,
        | "createdAt"
        | "updatedAt"
        | "deletedAt"
        | "publishedVersionId"
        | "allowedEmbedOrigins"
      > & {
        deletedAt?: Date | null;
        publishedVersionId?: string | null;
        allowedEmbedOrigins?: string[];
      };
    }): Promise<WidgetRow> => {
      for (const w of this.widgets.values()) {
        if (
          w.workspaceId === args.data.workspaceId &&
          w.slug === args.data.slug
        ) {
          throw new Error("Unique constraint failed on (workspaceId, slug)");
        }
      }
      const now = this.nextTimestamp();
      const created: WidgetRow = {
        ...args.data,
        publishedVersionId: args.data.publishedVersionId ?? null,
        allowedEmbedOrigins: args.data.allowedEmbedOrigins ?? [],
        deletedAt: args.data.deletedAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.widgets.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string; revision?: number };
      data: {
        name?: string;
        status?: WidgetStatus;
        publishedVersionId?: string | null;
        allowedEmbedOrigins?: string[];
        config?: Record<string, unknown>;
        deletedAt?: Date | null;
        revision?: { increment: number };
      };
    }): Promise<{ count: number }> => {
      const row = this.widgets.get(args.where.id);
      if (
        !row ||
        row.workspaceId !== args.where.workspaceId ||
        (args.where.revision !== undefined &&
          row.revision !== args.where.revision)
      ) {
        return { count: 0 };
      }
      const updated: WidgetRow = {
        ...row,
        name: args.data.name ?? row.name,
        status: args.data.status ?? row.status,
        publishedVersionId:
          args.data.publishedVersionId !== undefined
            ? args.data.publishedVersionId
            : row.publishedVersionId,
        allowedEmbedOrigins:
          args.data.allowedEmbedOrigins ?? row.allowedEmbedOrigins,
        config: args.data.config ?? row.config,
        deletedAt:
          args.data.deletedAt !== undefined
            ? args.data.deletedAt
            : row.deletedAt,
        revision: row.revision + (args.data.revision?.increment ?? 0),
        updatedAt: this.nextTimestamp(),
      };
      this.widgets.set(row.id, updated);
      return { count: 1 };
    },
    findMany: async (args: {
      where: {
        workspaceId: string;
        status?: WidgetStatus;
        deletedAt?: null;
        name?: { contains: string; mode?: string };
        OR?: Array<{
          name?: { contains: string };
          slug?: { contains: string };
        }>;
      };
      orderBy?: Array<Record<string, "asc" | "desc">>;
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<WidgetRow[]> => {
      let rows = Array.from(this.widgets.values()).filter(
        (w) => w.workspaceId === args.where.workspaceId,
      );
      if (args.where.deletedAt === null) {
        rows = rows.filter((w) => w.deletedAt === null);
      }
      if (args.where.status) {
        rows = rows.filter((w) => w.status === args.where.status);
      }
      const needle =
        args.where.name?.contains ??
        args.where.OR?.[0]?.name?.contains ??
        args.where.OR?.[1]?.slug?.contains;
      if (needle) {
        const q = needle.toLowerCase();
        rows = rows.filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            w.slug.toLowerCase().includes(q),
        );
      }
      const primaryOrder = args.orderBy?.[0];
      if (primaryOrder?.name === "asc") {
        rows.sort(
          (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
        );
      } else if (primaryOrder?.updatedAt === "asc") {
        rows.sort(
          (a, b) =>
            a.updatedAt.getTime() - b.updatedAt.getTime() ||
            a.id.localeCompare(b.id),
        );
      } else {
        rows.sort(
          (a, b) =>
            b.updatedAt.getTime() - a.updatedAt.getTime() ||
            b.id.localeCompare(a.id),
        );
      }
      if (args.cursor) {
        const index = rows.findIndex((row) => row.id === args.cursor?.id);
        rows = index < 0 ? [] : rows.slice(index + (args.skip ?? 0));
      }
      return args.take ? rows.slice(0, args.take) : rows;
    },
    count: async (args: {
      where: { workspaceId: string; status?: WidgetStatus; deletedAt?: null };
    }): Promise<number> => {
      let count = 0;
      for (const w of this.widgets.values()) {
        if (w.workspaceId !== args.where.workspaceId) continue;
        if (args.where.deletedAt === null && w.deletedAt !== null) continue;
        if (args.where.status && w.status !== args.where.status) continue;
        count += 1;
      }
      return count;
    },
  };

  readonly widgetVersion = {
    create: async (args: {
      data: Omit<
        WidgetVersionRow,
        "createdAt" | "approvedByUserId" | "approvedAt" | "publishedAt"
      > & {
        approvedByUserId?: string | null;
        approvedAt?: Date | null;
        publishedAt?: Date | null;
      };
    }): Promise<WidgetVersionRow> => {
      const created: WidgetVersionRow = {
        ...args.data,
        approvedByUserId: args.data.approvedByUserId ?? null,
        approvedAt: args.data.approvedAt ?? null,
        publishedAt: args.data.publishedAt ?? null,
        createdAt: this.nextTimestamp(),
      };
      this.widgetVersions.set(created.id, created);
      return created;
    },
    findFirst: async (args: {
      where: { id: string; workspaceId?: string; widgetId?: string };
    }): Promise<WidgetVersionRow | null> => {
      const v = this.widgetVersions.get(args.where.id);
      if (!v) return null;
      if (args.where.workspaceId && v.workspaceId !== args.where.workspaceId)
        return null;
      if (args.where.widgetId && v.widgetId !== args.where.widgetId)
        return null;
      return v;
    },
    findMany: async (args: {
      where: { workspaceId: string; widgetId: string };
      orderBy?: unknown;
    }): Promise<WidgetVersionRow[]> => {
      return Array.from(this.widgetVersions.values())
        .filter(
          (v) =>
            v.workspaceId === args.where.workspaceId &&
            v.widgetId === args.where.widgetId,
        )
        .sort((a, b) => b.versionNumber - a.versionNumber);
    },
    updateMany: async (args: {
      where: {
        id?: string;
        workspaceId: string;
        widgetId?: string;
        status?: string;
      };
      data: {
        status?: string;
        approvedByUserId?: string | null;
        approvedAt?: Date | null;
        publishedAt?: Date | null;
      };
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const [id, v] of this.widgetVersions.entries()) {
        if (v.workspaceId !== args.where.workspaceId) continue;
        if (args.where.id && v.id !== args.where.id) continue;
        if (args.where.widgetId && v.widgetId !== args.where.widgetId) continue;
        if (args.where.status && v.status !== args.where.status) continue;
        this.widgetVersions.set(id, {
          ...v,
          status: args.data.status ?? v.status,
          approvedByUserId:
            args.data.approvedByUserId !== undefined
              ? args.data.approvedByUserId
              : v.approvedByUserId,
          approvedAt:
            args.data.approvedAt !== undefined
              ? args.data.approvedAt
              : v.approvedAt,
          publishedAt:
            args.data.publishedAt !== undefined
              ? args.data.publishedAt
              : v.publishedAt,
        });
        count += 1;
      }
      return { count };
    },
  };

  readonly previewToken = {
    create: async (args: {
      data: Omit<PreviewTokenRow, "createdAt">;
    }): Promise<PreviewTokenRow> => {
      const created: PreviewTokenRow = {
        ...args.data,
        createdAt: this.nextTimestamp(),
      };
      this.previewTokens.set(created.id, created);
      return created;
    },
    findUnique: async (args: {
      where: { tokenHash: string };
    }): Promise<PreviewTokenRow | null> => {
      for (const t of this.previewTokens.values()) {
        if (t.tokenHash === args.where.tokenHash) return t;
      }
      return null;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string };
      data: { revokedAt: Date | null };
    }): Promise<{ count: number }> => {
      const t = this.previewTokens.get(args.where.id);
      if (!t || t.workspaceId !== args.where.workspaceId) return { count: 0 };
      this.previewTokens.set(t.id, { ...t, revokedAt: args.data.revokedAt });
      return { count: 1 };
    },
  };

  readonly clientApprovalRequest = {
    create: async (args: {
      data: Omit<ClientApprovalRequestRow, "createdAt">;
    }): Promise<ClientApprovalRequestRow> => {
      const created: ClientApprovalRequestRow = {
        ...args.data,
        createdAt: this.nextTimestamp(),
      };
      this.clientApprovalRequests.set(created.id, created);
      return created;
    },
    findUnique: async (args: {
      where: { tokenHash: string };
    }): Promise<ClientApprovalRequestRow | null> => {
      for (const req of this.clientApprovalRequests.values()) {
        if (req.tokenHash === args.where.tokenHash) return req;
      }
      return null;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId?: string; status?: string };
      data: {
        status?: string;
        acceptedByEmail?: string | null;
        acceptedAt?: Date | null;
        notes?: string | null;
        revokedAt?: Date | null;
      };
    }): Promise<{ count: number }> => {
      const req = this.clientApprovalRequests.get(args.where.id);
      if (!req) return { count: 0 };
      if (args.where.workspaceId && req.workspaceId !== args.where.workspaceId)
        return { count: 0 };
      if (args.where.status && req.status !== args.where.status)
        return { count: 0 };
      this.clientApprovalRequests.set(req.id, {
        ...req,
        status: args.data.status ?? req.status,
        acceptedByEmail:
          args.data.acceptedByEmail !== undefined
            ? args.data.acceptedByEmail
            : req.acceptedByEmail,
        acceptedAt:
          args.data.acceptedAt !== undefined
            ? args.data.acceptedAt
            : req.acceptedAt,
        notes: args.data.notes !== undefined ? args.data.notes : req.notes,
        revokedAt:
          args.data.revokedAt !== undefined
            ? args.data.revokedAt
            : req.revokedAt,
      });
      return { count: 1 };
    },
  };

  readonly systemTemplatePublication = {
    findMany: async () => [] as { id: string }[],
  };

  readonly templateFavorite = {
    findMany: async (args: {
      where: { workspaceId: string; userId: string };
    }): Promise<TemplateFavoriteRow[]> => {
      return Array.from(this.templateFavorites.values()).filter(
        (f) =>
          f.workspaceId === args.where.workspaceId &&
          f.userId === args.where.userId,
      );
    },
    upsert: async (args: {
      where: {
        workspaceId_userId_templateId: {
          workspaceId: string;
          userId: string;
          templateId: string;
        };
      };
      create: Omit<TemplateFavoriteRow, "createdAt">;
      update: Record<string, never>;
    }): Promise<TemplateFavoriteRow> => {
      const { workspaceId, userId, templateId } =
        args.where.workspaceId_userId_templateId;
      for (const f of this.templateFavorites.values()) {
        if (
          f.workspaceId === workspaceId &&
          f.userId === userId &&
          f.templateId === templateId
        ) {
          return f;
        }
      }
      const created: TemplateFavoriteRow = {
        ...args.create,
        createdAt: this.nextTimestamp(),
      };
      this.templateFavorites.set(created.id, created);
      return created;
    },
    deleteMany: async (args: {
      where: { workspaceId: string; userId: string; templateId: string };
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const [id, f] of this.templateFavorites.entries()) {
        if (
          f.workspaceId === args.where.workspaceId &&
          f.userId === args.where.userId &&
          f.templateId === args.where.templateId
        ) {
          this.templateFavorites.delete(id);
          count += 1;
        }
      }
      return { count };
    },
  };

  readonly workspaceEvent = {
    createMany: async (args: {
      data: (Omit<WorkspaceEventRow, "createdAt"> & { createdAt?: Date })[];
    }): Promise<{ count: number }> => {
      for (const data of args.data) await this.workspaceEvent.create({ data });
      return { count: args.data.length };
    },

    create: async (args: {
      data: Omit<WorkspaceEventRow, "createdAt"> & { createdAt?: Date };
    }): Promise<WorkspaceEventRow> => {
      const created: WorkspaceEventRow = {
        ...args.data,
        createdAt: args.data.createdAt ?? this.nextTimestamp(),
      };
      this.workspaceEvents.set(created.id, created);
      return created;
    },
    findMany: async (args: {
      where: {
        workspaceId: string;
        OR?: Array<{
          createdAt?: { lt: Date };
          AND?: Array<{ createdAt?: Date; id?: { lt: string } }>;
        }>;
      };
      orderBy?: unknown;
      take?: number;
    }): Promise<WorkspaceEventRow[]> => {
      let rows = Array.from(this.workspaceEvents.values()).filter(
        (e) => e.workspaceId === args.where.workspaceId,
      );
      rows.sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });
      if (args.where.OR && args.where.OR.length === 2) {
        const ltDate = args.where.OR[0]?.createdAt?.lt;
        const eqDate = args.where.OR[1]?.AND?.[0]?.createdAt;
        const ltId = args.where.OR[1]?.AND?.[1]?.id?.lt;
        if (ltDate && eqDate && ltId) {
          rows = rows.filter(
            (e) =>
              e.createdAt.getTime() < ltDate.getTime() ||
              (e.createdAt.getTime() === eqDate.getTime() &&
                e.id.localeCompare(ltId) < 0),
          );
        }
      }
      return args.take ? rows.slice(0, args.take) : rows;
    },
  };

  readonly analyticsEvent = {
    createMany: async (args: {
      data: (Omit<AnalyticsEventRow, "createdAt"> & { createdAt?: Date })[];
    }): Promise<{ count: number }> => {
      for (const data of args.data) await this.analyticsEvent.create({ data });
      return { count: args.data.length };
    },

    create: async (args: {
      data: Omit<AnalyticsEventRow, "createdAt"> & { createdAt?: Date };
    }): Promise<AnalyticsEventRow> => {
      const created: AnalyticsEventRow = {
        ...args.data,
        createdAt: args.data.createdAt ?? this.nextTimestamp(),
      };
      this.analyticsEvents.set(created.id, created);
      return created;
    },
    count: async (args: {
      where: {
        workspaceId: string;
        widgetId?: string;
        eventType?: AnalyticsEventType;
        createdAt?: { gte?: Date; lt?: Date };
      };
    }): Promise<number> => {
      let total = 0;
      for (const ev of this.analyticsEvents.values()) {
        if (ev.workspaceId !== args.where.workspaceId) continue;
        if (args.where.widgetId && ev.widgetId !== args.where.widgetId)
          continue;
        if (args.where.eventType && ev.eventType !== args.where.eventType)
          continue;
        if (
          args.where.createdAt?.gte &&
          ev.createdAt.getTime() < args.where.createdAt.gte.getTime()
        ) {
          continue;
        }
        if (
          args.where.createdAt?.lt &&
          ev.createdAt.getTime() >= args.where.createdAt.lt.getTime()
        ) {
          continue;
        }
        total += 1;
      }
      return total;
    },
  };

  readonly leadNotes: { workspaceId: string; leadId: string; body: string; createdAt: Date }[] = [];
  readonly leadNote = {
    findMany: async ({ where, take }: { where: { workspaceId: string; leadId: string }; take: number }) =>
      this.leadNotes
        .filter((row) => row.workspaceId === where.workspaceId && row.leadId === where.leadId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, take),
  };

  readonly lead = {
    create: async (args: {
      data: {
        id: string;
        workspaceId: string;
        widgetId: string;
        versionId?: string | null;
        versionChecksum?: string | null;
        idempotencyKey?: string | null;
        name: string;
        contact: string;
        status?: string;
        inputs?: Record<string, unknown>;
        quoteTotal?: number;
        currency?: string;
        locale?: string;
        breakdown?: unknown[];
        acceptedAddonIds?: string[];
        declinedAddonIds?: string[];
        consentVersion?: string;
        consentedAt?: Date;
        receiptCode?: string | null;
        notes?: string | null;
        createdAt?: Date;
      };
    }): Promise<LeadRow> => {
      if (args.data.idempotencyKey) {
        for (const existing of this.leads.values()) {
          if (
            existing.workspaceId === args.data.workspaceId &&
            existing.idempotencyKey === args.data.idempotencyKey
          ) {
            throw new Error(
              "Unique constraint failed on (workspaceId, idempotencyKey)",
            );
          }
        }
      }
      const created: LeadRow = {
        id: args.data.id,
        workspaceId: args.data.workspaceId,
        widgetId: args.data.widgetId,
        versionId: args.data.versionId ?? null,
        versionChecksum: args.data.versionChecksum ?? null,
        idempotencyKey: args.data.idempotencyKey ?? null,
        name: args.data.name,
        contact: args.data.contact,
        status: args.data.status ?? "new",
        inputs: args.data.inputs ?? {},
        quoteTotal: args.data.quoteTotal ?? 0,
        currency: args.data.currency ?? "USD",
        locale: args.data.locale ?? "en",
        breakdown: args.data.breakdown ?? [],
        acceptedAddonIds: args.data.acceptedAddonIds ?? [],
        declinedAddonIds: args.data.declinedAddonIds ?? [],
        consentVersion: args.data.consentVersion ?? "2026-12-v1",
        consentedAt: args.data.consentedAt ?? new Date(),
        receiptCode: args.data.receiptCode ?? null,
        notes: args.data.notes ?? null,
        createdAt: args.data.createdAt ?? this.nextTimestamp(),
      };
      this.leads.set(created.id, created);
      return created;
    },
    findFirst: async (args: {
      where: { workspaceId: string; idempotencyKey?: string; id?: string };
    }): Promise<LeadRow | null> => {
      for (const l of this.leads.values()) {
        if (l.workspaceId !== args.where.workspaceId) continue;
        if (args.where.id && l.id !== args.where.id) continue;
        if (
          args.where.idempotencyKey &&
          l.idempotencyKey !== args.where.idempotencyKey
        ) {
          continue;
        }
        return l;
      }
      return null;
    },
    count: async (args: {
      where: {
        workspaceId: string;
        widgetId?: string;
        createdAt?: { gte?: Date; lt?: Date };
      };
    }): Promise<number> => {
      let total = 0;
      for (const l of this.leads.values()) {
        if (l.workspaceId !== args.where.workspaceId) continue;
        if (args.where.widgetId && l.widgetId !== args.where.widgetId) continue;
        if (
          args.where.createdAt?.gte &&
          l.createdAt.getTime() < args.where.createdAt.gte.getTime()
        ) {
          continue;
        }
        if (
          args.where.createdAt?.lt &&
          l.createdAt.getTime() >= args.where.createdAt.lt.getTime()
        ) {
          continue;
        }
        total += 1;
      }
      return total;
    },
    findMany: async (args: {
      where: {
        workspaceId: string;
        OR?: Array<{
          name?: { contains: string };
          contact?: { contains: string };
        }>;
      };
      orderBy?: unknown;
      take?: number;
    }): Promise<LeadRow[]> => {
      let rows = Array.from(this.leads.values()).filter(
        (l) => l.workspaceId === args.where.workspaceId,
      );
      if (args.where.OR && args.where.OR.length > 0) {
        const needle = (
          args.where.OR[0]?.name?.contains ??
          args.where.OR[1]?.contact?.contains ??
          ""
        ).toLowerCase();
        if (needle) {
          rows = rows.filter(
            (l) =>
              l.name.toLowerCase().includes(needle) ||
              l.contact.toLowerCase().includes(needle),
          );
        }
      }
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return args.take ? rows.slice(0, args.take) : rows;
    },
  };

  readonly rateCard = {
    findMany: async (args: {
      where: { workspaceId: string };
      orderBy?: unknown;
    }): Promise<RateCardRow[]> => {
      return Array.from(this.rateCards.values())
        .filter((r) => r.workspaceId === args.where.workspaceId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    },
    findFirst: async (args: {
      where: { id: string; workspaceId: string };
    }): Promise<RateCardRow | null> => {
      const row = this.rateCards.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId) return null;
      return row;
    },
    create: async (args: {
      data: Omit<RateCardRow, "createdAt" | "updatedAt">;
    }): Promise<RateCardRow> => {
      const now = this.nextTimestamp();
      const created: RateCardRow = {
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.rateCards.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string };
      data: { currentVersion?: number; sourceType?: string };
    }): Promise<{ count: number }> => {
      const row = this.rateCards.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId)
        return { count: 0 };
      const updated: RateCardRow = {
        ...row,
        currentVersion: args.data.currentVersion ?? row.currentVersion,
        sourceType: args.data.sourceType ?? row.sourceType,
        updatedAt: this.nextTimestamp(),
      };
      this.rateCards.set(row.id, updated);
      return { count: 1 };
    },
  };

  readonly rateCardVersion = {
    findMany: async (args: {
      where: { workspaceId: string; rateCardId: string; status?: string };
      orderBy?: unknown;
    }): Promise<RateCardVersionRow[]> => {
      return Array.from(this.rateCardVersions.values())
        .filter(
          (v) =>
            v.workspaceId === args.where.workspaceId &&
            v.rateCardId === args.where.rateCardId &&
            (!args.where.status || v.status === args.where.status),
        )
        .sort((a, b) => b.versionNumber - a.versionNumber);
    },
    findFirst: async (args: {
      where: {
        id?: string;
        workspaceId: string;
        rateCardId?: string;
        versionNumber?: number;
      };
    }): Promise<RateCardVersionRow | null> => {
      for (const v of this.rateCardVersions.values()) {
        if (v.workspaceId !== args.where.workspaceId) continue;
        if (args.where.id && v.id !== args.where.id) continue;
        if (args.where.rateCardId && v.rateCardId !== args.where.rateCardId)
          continue;
        if (
          args.where.versionNumber !== undefined &&
          v.versionNumber !== args.where.versionNumber
        ) {
          continue;
        }
        return v;
      }
      return null;
    },
    create: async (args: {
      data: Omit<RateCardVersionRow, "createdAt">;
    }): Promise<RateCardVersionRow> => {
      const created: RateCardVersionRow = {
        ...args.data,
        createdAt: this.nextTimestamp(),
      };
      this.rateCardVersions.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string };
      data: {
        status?: string;
        extractedRates?: unknown[];
        confidenceFlags?: unknown[];
        confirmedByUserId?: string | null;
        confirmedAt?: Date | null;
      };
    }): Promise<{ count: number }> => {
      const row = this.rateCardVersions.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId)
        return { count: 0 };
      const updated: RateCardVersionRow = {
        ...row,
        status: args.data.status ?? row.status,
        extractedRates: args.data.extractedRates ?? row.extractedRates,
        confidenceFlags: args.data.confidenceFlags ?? row.confidenceFlags,
        confirmedByUserId:
          args.data.confirmedByUserId !== undefined
            ? args.data.confirmedByUserId
            : row.confirmedByUserId,
        confirmedAt:
          args.data.confirmedAt !== undefined
            ? args.data.confirmedAt
            : row.confirmedAt,
      };
      this.rateCardVersions.set(row.id, updated);
      return { count: 1 };
    },
  };

  readonly documentUploadJob = {
    create: async (args: {
      data: Omit<DocumentUploadJobRow, "createdAt" | "updatedAt">;
    }): Promise<DocumentUploadJobRow> => {
      const now = this.nextTimestamp();
      const created: DocumentUploadJobRow = {
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.documentUploadJobs.set(created.id, created);
      return created;
    },
    findFirst: async (args: {
      where: { id: string; workspaceId: string };
    }): Promise<DocumentUploadJobRow | null> => {
      const row = this.documentUploadJobs.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId) return null;
      return row;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string };
      data: {
        status?: string;
        errorMessage?: string | null;
        extractedVersionId?: string | null;
      };
    }): Promise<{ count: number }> => {
      const row = this.documentUploadJobs.get(args.where.id);
      if (!row || row.workspaceId !== args.where.workspaceId)
        return { count: 0 };
      const updated: DocumentUploadJobRow = {
        ...row,
        status: args.data.status ?? row.status,
        errorMessage:
          args.data.errorMessage !== undefined
            ? args.data.errorMessage
            : row.errorMessage,
        extractedVersionId:
          args.data.extractedVersionId !== undefined
            ? args.data.extractedVersionId
            : row.extractedVersionId,
        updatedAt: this.nextTimestamp(),
      };
      this.documentUploadJobs.set(row.id, updated);
      return { count: 1 };
    },
  };

  readonly aiUsageEvent = {
    create: async (args: {
      data: Omit<AiUsageEventRow, "createdAt"> & { createdAt?: Date };
    }): Promise<AiUsageEventRow> => {
      const created: AiUsageEventRow = {
        ...args.data,
        createdAt: args.data.createdAt ?? new Date(),
      };
      this.aiUsageEvents.set(created.id, created);
      return created;
    },
    updateMany: async (args: {
      where: { id: string; workspaceId: string; status?: string };
      data: { status?: string; model?: string; creditsUsed?: number };
    }) => {
      const row = this.aiUsageEvents.get(args.where.id);
      if (
        !row ||
        row.workspaceId !== args.where.workspaceId ||
        (args.where.status && row.status !== args.where.status)
      )
        return { count: 0 };
      this.aiUsageEvents.set(row.id, { ...row, ...args.data });
      return { count: 1 };
    },
    aggregate: async (args: {
      where: {
        workspaceId: string;
        status?: string;
        createdAt?: { gte?: Date };
      };
      _sum: { creditsUsed: true };
    }): Promise<{ _sum: { creditsUsed: number | null } }> => {
      let sum = 0;
      let matched = false;
      for (const ev of this.aiUsageEvents.values()) {
        if (ev.workspaceId !== args.where.workspaceId) continue;
        if (args.where.status && ev.status !== args.where.status) continue;
        if (
          args.where.createdAt?.gte &&
          ev.createdAt.getTime() < args.where.createdAt.gte.getTime()
        ) {
          continue;
        }
        sum += ev.creditsUsed;
        matched = true;
      }
      return { _sum: { creditsUsed: matched ? sum : null } };
    },
  };
}
