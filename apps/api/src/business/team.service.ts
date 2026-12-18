import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedPrincipal } from "../auth/auth.types";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";
import { encryptSecret } from "./secrets";
import { InviteInput, MemberInput } from "./contracts";
export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export function capabilityError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const code = String(error.meta?.code ?? "");
    if (code === "BK410")
      throw new GoneException(
        "This invitation expired. Ask an administrator to send a new invitation.",
      );
    if (code === "BK403")
      throw new ForbiddenException(
        "This action is not allowed for this account",
      );
    if (code === "BK409")
      throw new ConflictException("This request changed or was already used");
  }
  throw error;
}
@Injectable()
export class TeamService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private async lock(tx: Prisma.TransactionClient, workspaceId: string) {
    await tx.workspace.updateMany({
      where: { id: workspaceId },
      data: { updatedAt: new Date() },
    });
  }
  async members(tenant: TenantContext) {
    const members = await this.prisma.membership.findMany({
      where: { workspaceId: tenant.workspaceId, status: "active" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 50,
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        revision: true,
        createdAt: true,
        user: { select: { displayName: true, email: true } },
      },
    });
    const invitations = await this.prisma.teamInvitation.findMany({
      where: { workspaceId: tenant.workspaceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        revision: true,
        expiresAt: true,
        createdAt: true,
        deliveryStatus: true,
      },
    });
    return {
      actorUserId: tenant.userId,
      actorRole: tenant.role,
      members,
      invitations: invitations.map((invite) => ({
        ...invite,
        status:
          invite.status === "pending" && invite.expiresAt <= new Date()
            ? "expired"
            : invite.status,
      })),
    };
  }
  async invite(tenant: TenantContext, input: z.infer<typeof InviteInput>) {
    const raw = randomBytes(32).toString("hex");
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenant.workspaceId);
      await tx.teamInvitation.updateMany({
        where: {
          workspaceId: tenant.workspaceId,
          email: input.email,
          status: "pending",
          expiresAt: { lte: new Date() },
        },
        data: { status: "expired" },
      });
      const [active, pending, duplicate] = await Promise.all([
        tx.membership.count({
          where: { workspaceId: tenant.workspaceId, status: "active" },
        }),
        tx.teamInvitation.count({
          where: {
            workspaceId: tenant.workspaceId,
            status: "pending",
            expiresAt: { gt: new Date() },
          },
        }),
        tx.teamInvitation.findFirst({
          where: {
            workspaceId: tenant.workspaceId,
            email: input.email,
            status: "pending",
          },
        }),
      ]);
      if (active + pending >= 50)
        throw new BadRequestException(
          "This workspace supports up to 50 active members and pending invitations",
        );
      if (duplicate)
        throw new ConflictException(
          "An invitation already exists for this email",
        );
      const member = await tx.membership.findFirst({
        where: {
          workspaceId: tenant.workspaceId,
          status: "active",
          user: { email: input.email },
        },
      });
      if (member)
        throw new ConflictException(
          "This email already belongs to the active team",
        );
      const invitation = await tx.teamInvitation.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          email: input.email,
          role: input.role,
          invitedByUserId: tenant.userId,
          tokenHash: tokenHash(raw),
          tokenEncrypted: encryptSecret(raw, "team-invitation"),
          expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "team.invitation_created",
          entityType: "team_invitation",
          entityId: invitation.id,
          summary: "Created a team invitation",
          metadata: { role: input.role },
        },
      });
      return {
        id: invitation.id,
        revision: invitation.revision,
        expiresAt: invitation.expiresAt,
        inviteUrl:
          (process.env.STUDIO_ORIGIN ?? "http://127.0.0.1:3000") +
          "/join?token=" +
          raw,
        deliveryStatus: invitation.deliveryStatus,
      };
    });
  }
  async revoke(tenant: TenantContext, id: string, header: string | undefined) {
    const revision = parseIfMatchRevision(header);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenant.workspaceId);
      const updated = await tx.teamInvitation.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision,
          status: { in: ["pending", "expired"] },
        },
        data: {
          status: "revoked",
          deliveryStatus: "cancelled",
          revision: { increment: 1 },
          tokenEncrypted: "",
        },
      });
      if (!updated.count)
        throw new ConflictException(
          "This invitation changed. Refresh the team list.",
        );
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "team.invitation_revoked",
          entityType: "team_invitation",
          entityId: id,
          summary: "Revoked a team invitation",
        },
      });
      return { id, revoked: true };
    });
  }
  async resend(tenant: TenantContext, id: string, header: string | undefined) {
    const revision = parseIfMatchRevision(header),
      raw = randomBytes(32).toString("hex");
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenant.workspaceId);
      const current = await tx.teamInvitation.findFirst({
        where: { id, workspaceId: tenant.workspaceId },
      });
      if (!current) throw new NotFoundException("Invitation not found");
      const duplicate = await tx.teamInvitation.findFirst({
        where: {
          workspaceId: tenant.workspaceId,
          email: current.email,
          status: "pending",
          id: { not: id },
        },
      });
      if (duplicate)
        throw new ConflictException(
          "A newer invitation already exists for this email",
        );
      const updated = await tx.teamInvitation.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision,
          status: { not: "accepted" },
        },
        data: {
          status: "pending",
          tokenHash: tokenHash(raw),
          tokenEncrypted: encryptSecret(raw, "team-invitation"),
          expiresAt: new Date(Date.now() + 7 * 86400000),
          deliveryStatus: "pending",
          attempts: 0,
          leaseToken: null,
          leaseExpiresAt: null,
          nextAttemptAt: new Date(),
          revision: { increment: 1 },
        },
      });
      if (!updated.count)
        throw new ConflictException("This invitation changed or was accepted.");
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "team.invitation_resent",
          entityType: "team_invitation",
          entityId: id,
          summary: "Reissued a team invitation",
        },
      });
      return {
        id,
        revision: revision + 1,
        inviteUrl:
          (process.env.STUDIO_ORIGIN ?? "http://127.0.0.1:3000") +
          "/join?token=" +
          raw,
      };
    });
  }
  async member(
    tenant: TenantContext,
    id: string,
    input: z.infer<typeof MemberInput> | null,
    header: string | undefined,
  ) {
    const revision = parseIfMatchRevision(header);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, tenant.workspaceId);
      const member = await tx.membership.findFirst({
        where: { id, workspaceId: tenant.workspaceId, status: "active" },
      });
      if (!member) throw new NotFoundException("Active member not found");
      const active = await tx.$queryRaw<{ active: boolean }[]>(
        Prisma.sql`SELECT buildkit_private.lock_team_account(${tenant.workspaceId}::uuid,${member.userId}::uuid) AS active`,
      );
      if (!active[0]?.active)
        throw new ConflictException("This account is no longer active");
      if (
        tenant.role !== "owner" &&
        (member.role === "owner" || input?.role === "owner")
      )
        throw new ForbiddenException(
          "Only an owner can change workspace ownership",
        );
      if (member.role === "owner" && input?.role !== "owner") {
        const owners = await tx.membership.count({
          where: {
            workspaceId: tenant.workspaceId,
            status: "active",
            role: "owner",
            user: { disabledAt: null },
          },
        });
        if (owners <= 1)
          throw new ConflictException(
            "Keep at least one active owner. Transfer ownership first.",
          );
      }
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "team.member_changed",
          entityType: "membership",
          entityId: id,
          summary: input
            ? "Changed a team member role"
            : "Removed a team member",
          metadata: {
            userId: member.userId,
            role: input?.role ?? member.role,
            status: input ? "active" : "disabled",
          },
        },
      });
      const changed = await tx.membership.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision,
          status: "active",
        },
        data: input
          ? { role: input.role, revision: { increment: 1 } }
          : { status: "disabled", revision: { increment: 1 } },
      });
      if (!changed.count)
        throw new ConflictException(
          "This membership changed. Refresh the team.",
        );
      return {
        id,
        role: input?.role ?? member.role,
        status: input ? "active" : "disabled",
        revision: revision + 1,
      };
    });
  }
  async preview(token: string) {
    try {
      const rows = await this.prisma.$transaction((tx) =>
        tx.$queryRaw<
          {
            workspaceId: string;
            workspaceName: string;
            role: string;
            expiresAt: Date;
          }[]
        >(
          Prisma.sql`SELECT * FROM buildkit_private.preview_invitation(${tokenHash(token)})`,
        ),
      );
      if (!rows[0])
        throw new NotFoundException(
          "This invitation is unavailable or expired",
        );
      return rows[0];
    } catch (error) {
      return capabilityError(error);
    }
  }
  async accept(principal: AuthenticatedPrincipal, token: string) {
    if (!principal.email)
      throw new ForbiddenException("Sign in with the invited email address");
    try {
      const rows = await this.prisma.$transaction((tx) =>
        tx.$queryRaw<
          { workspaceId: string; membershipId: string; role: string }[]
        >(
          Prisma.sql`SELECT * FROM buildkit_private.accept_invitation(${tokenHash(token)})`,
        ),
      );
      if (!rows[0])
        throw new ForbiddenException(
          "Use the invited email account to accept this invitation",
        );
      return rows[0];
    } catch (error) {
      return capabilityError(error);
    }
  }
}
