import type {
  DiscoverySessionStatus,
  MembershipRole,
  MembershipStatus,
  WidgetStatus,
  WorkspaceStatus,
} from '../../src/common/contracts';

export interface UserRow {
  id: string;
  displayName: string | null;
  disabledAt: Date | null;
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
  config: Record<string, unknown>;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  status: WorkspaceStatus;
  deletionRequestedAt: Date | null;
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
  config: Record<string, unknown>;
  revision: number;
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
  config: Record<string, unknown>;
  revision: number;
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
  config: Record<string, unknown>;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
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

  private clockTick = 0;

  private nextTimestamp(): Date {
    this.clockTick += 10;
    return new Date(1_760_000_000_000 + this.clockTick);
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
      create: { id: string; displayName?: string | null; disabledAt?: Date | null };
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

      if (typeof args.take === 'number') {
        items = items.slice(0, args.take);
      }

      return items;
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
          throw new Error('Unique constraint failed on slug');
        }
      }
      const now = this.nextTimestamp();
      const created: WorkspaceRow = {
        id: args.data.id,
        name: args.data.name,
        slug: args.data.slug,
        status: args.data.status,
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
      (MembershipRow & { workspace: Pick<WorkspaceRow, 'id' | 'status'> }) | null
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
          workspace: Pick<WorkspaceRow, 'name' | 'slug' | 'status'>;
        }
      >
    > => {
      const results: Array<
        MembershipRow & {
          workspace: Pick<WorkspaceRow, 'name' | 'slug' | 'status'>;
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
          throw new Error('Unique constraint failed on (workspaceId, userId)');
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
          throw new Error('Unique constraint failed on workspaceId');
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
      data: Omit<DiscoverySessionRow, 'createdAt' | 'updatedAt'>;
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
  };

  readonly widget = {
    findFirst: async (args: {
      where: { workspaceId: string; slug?: string; id?: string };
    }): Promise<WidgetRow | null> => {
      for (const w of this.widgets.values()) {
        if (w.workspaceId !== args.where.workspaceId) continue;
        if (args.where.slug && w.slug !== args.where.slug) continue;
        if (args.where.id && w.id !== args.where.id) continue;
        return w;
      }
      return null;
    },
    create: async (args: {
      data: Omit<WidgetRow, 'createdAt' | 'updatedAt'>;
    }): Promise<WidgetRow> => {
      for (const w of this.widgets.values()) {
        if (
          w.workspaceId === args.data.workspaceId &&
          w.slug === args.data.slug
        ) {
          throw new Error('Unique constraint failed on (workspaceId, slug)');
        }
      }
      const now = this.nextTimestamp();
      const created: WidgetRow = {
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      this.widgets.set(created.id, created);
      return created;
    },
  };
}
