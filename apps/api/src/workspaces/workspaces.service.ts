import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { workspaceQuota } from "../billing/workspace-quota";
import type { Prisma } from "@prisma/client";
import {
  type BusinessProfileDto,
  type CreateWorkspaceInput,
  type PageDto,
  type PaginationQueryInput,
  type UpdateBusinessProfileInput,
  UuidSchema,
  type WorkspaceDto,
} from "../common/contracts";
import { effectiveProfile, normalizeProfile, record } from "../business/facts";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";

interface WorkspaceCursorPayload {
  createdAt: string;
  id: string;
}

function encodeCursor(payload: WorkspaceCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor(raw: string): { createdAt: Date; id: string } {
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as Partial<WorkspaceCursorPayload>;
    if (
      typeof parsed.createdAt !== "string" ||
      typeof parsed.id !== "string" ||
      !UuidSchema.safeParse(parsed.id).success
    ) {
      throw new Error("Invalid cursor shape");
    }
    const date = new Date(parsed.createdAt);
    if (Number.isNaN(date.getTime())) {
      throw new Error("Invalid cursor date");
    }
    return { createdAt: date, id: parsed.id };
  } catch {
    throw new BadRequestException({
      code: "INVALID_CURSOR",
      message: "Pagination cursor is invalid",
    });
  }
}

export function parseIfMatchRevision(headerValue: string | undefined): number {
  if (!headerValue || headerValue.trim().length === 0) {
    throw new HttpException(
      {
        code: "PRECONDITION_REQUIRED",
        message: "If-Match header is required",
      },
      HttpStatus.PRECONDITION_REQUIRED,
    );
  }

  const normalized = headerValue
    .trim()
    .replace(/^W\//, "")
    .replace(/^"|"$/g, "");
  if (!/^[1-9]\d*$/.test(normalized)) {
    throw new BadRequestException({
      code: "INVALID_IF_MATCH",
      message: "If-Match header must be a positive integer revision",
    });
  }

  return Number(normalized);
}

@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async listForUser(
    userId: string,
    query: PaginationQueryInput,
  ): Promise<
    PageDto<WorkspaceDto> & {
      creationQuota: Awaited<ReturnType<typeof workspaceQuota>>;
    }
  > {
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    const take = query.limit + 1;

    const where: Prisma.WorkspaceWhereInput = {
      status: { not: "deleting" },
      memberships: {
        some: {
          userId,
          status: "active",
        },
      },
      ...(cursor
        ? {
            OR: [
              { createdAt: { gt: cursor.createdAt } },
              {
                AND: [
                  { createdAt: cursor.createdAt },
                  { id: { gt: cursor.id } },
                ],
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.workspace.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return {
      creationQuota: await this.prisma.$transaction((tx) =>
        workspaceQuota(tx, userId),
      ),
      items: pageRows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
      })),
      nextCursor:
        hasMore && last
          ? encodeCursor({
              createdAt: last.createdAt.toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async createWorkspace(
    userId: string,
    input: CreateWorkspaceInput,
  ): Promise<WorkspaceDto> {
    const existingSlug = await this.prisma.workspace.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });

    if (existingSlug) {
      throw new ConflictException({
        code: "WORKSPACE_SLUG_TAKEN",
        message: "Workspace slug is already in use",
      });
    }

    const workspaceId = randomUUID();
    const membershipId = randomUUID();
    const profileId = randomUUID();

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.user.upsert({
        where: { id: userId },
        create: { id: userId },
        update: {},
      });

      // Serialize simultaneous creation attempts for the same owner.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(28417,hashtext(${userId}))`;
      const quota = await workspaceQuota(tx, userId);
      if (quota && quota.used >= quota.limit)
        throw new ConflictException({
          code: "WORKSPACE_LIMIT_REACHED",
          message: "Your account has reached its workspace limit.",
        });
      const workspace = await tx.workspace.create({
        data: {
          id: workspaceId,
          createdByUserId: userId,
          name: input.name,
          slug: input.slug,
          status: "active",
        },
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
        },
      });

      await tx.membership.create({
        data: {
          id: membershipId,
          workspaceId,
          userId,
          role: "owner",
          status: "active",
        },
      });

      await tx.businessProfile.create({
        data: {
          id: profileId,
          workspaceId,
          legalName: input.name,
          timezone: "UTC",
          profile: {},
          revision: 1,
        },
      });

      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId,
          actorUserId: userId,
          action: "workspace.created",
          entityType: "workspace",
          entityId: workspaceId,
          summary: `Created workspace "${input.name}"`,
          metadata: { slug: input.slug },
        },
      });

      return workspace;
    });

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      status: created.status,
    };
  }

  async getWorkspace(tenant: TenantContext): Promise<WorkspaceDto> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: tenant.workspaceId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
      },
    });

    if (!workspace || workspace.status === "deleting") {
      throw new NotFoundException({
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found",
      });
    }

    return workspace;
  }

  async getBusinessProfile(tenant: TenantContext): Promise<BusinessProfileDto> {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { workspaceId: tenant.workspaceId },
      select: {
        id: true,
        legalName: true,
        industryId: true,
        countryCode: true,
        timezone: true,
        profile: true,
        revision: true,
        updatedAt: true,
      },
    });

    if (!profile) {
      throw new NotFoundException({
        code: "PROFILE_NOT_FOUND",
        message: "Business profile not found",
      });
    }

    return {
      id: profile.id,
      legalName: profile.legalName,
      industryId: profile.industryId,
      countryCode: profile.countryCode,
      timezone: profile.timezone,
      profile: effectiveProfile(profile.profile),
      revision: profile.revision,
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  async updateBusinessProfile(
    tenant: TenantContext,
    input: UpdateBusinessProfileInput,
    ifMatchHeader: string | undefined,
  ): Promise<BusinessProfileDto> {
    const expectedRevision = parseIfMatchRevision(ifMatchHeader);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.businessProfile.findUnique({
        where: { workspaceId: tenant.workspaceId },
      });
      if (!current) throw new NotFoundException("Business profile not found");
      await tx.businessProfileVersion.upsert({
        where: {
          workspaceId_revision: {
            workspaceId: tenant.workspaceId,
            revision: current.revision,
          },
        },
        create: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          revision: current.revision,
          snapshot: {
            legalName: current.legalName,
            industryId: current.industryId,
            countryCode: current.countryCode,
            timezone: current.timezone,
            profile: record(current.profile),
          } as Prisma.InputJsonValue,
          actorUserId: tenant.userId,
        },
        update: {},
      });
      const updatedCount = await tx.businessProfile.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          revision: expectedRevision,
        },
        data: {
          legalName: input.legalName,
          industryId: input.industryId ?? null,
          countryCode: input.countryCode ?? null,
          timezone: input.timezone,
          profile: normalizeProfile(
            input.profile,
            current.profile,
            tenant.userId,
          ) as Prisma.InputJsonValue,
          revision: { increment: 1 },
        },
      });

      if (updatedCount.count === 0) {
        const current = await tx.businessProfile.findUnique({
          where: { workspaceId: tenant.workspaceId },
          select: { revision: true },
        });

        if (!current) {
          throw new NotFoundException({
            code: "PROFILE_NOT_FOUND",
            message: "Business profile not found",
          });
        }

        throw new ConflictException({
          code: "REVISION_CONFLICT",
          message: `Profile revision mismatch; current revision is ${current.revision}`,
        });
      }

      const saved = await this.getBusinessProfile(tenant);
      await tx.businessProfileVersion.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          revision: saved.revision,
          snapshot: saved as unknown as Prisma.InputJsonValue,
          actorUserId: tenant.userId,
        },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "profile.updated",
          entityType: "business_profile",
          entityId: saved.id,
          summary: "Updated business profile",
          metadata: { revision: saved.revision },
        },
      });
      return saved;
    });
  }
}
