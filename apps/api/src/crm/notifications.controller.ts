import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Query,
  Req,
  Inject,
  UseGuards,
  BadRequestException,
  Header,
  HttpCode,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import {
  CurrentTenant,
  RequireRoles,
  WorkspaceAuthGuard,
  type TenantContext,
} from "../tenancy/tenant-context";
import { PrismaService } from "../prisma/prisma.service";
import { parseWithZod } from "../common/zod-validation";
import { readUnsubscribeToken } from "./notification-token";
@Controller("workspaces/:workspaceId/notifications")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class NotificationsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  @Get("preferences")
  @RequireRoles("owner", "admin", "editor")
  async preferences(@CurrentTenant() tenant: TenantContext) {
    const preference = await this.prisma.notificationPreference.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: tenant.workspaceId,
          userId: tenant.userId,
        },
      },
    });
    return {
      deliveryMode:
        process.env.NOTIFICATION_DELIVERY_MODE ??
        (process.env.NODE_ENV === "production" ? "resend" : "capture"),
      canViewDeliveries: ["owner", "admin"].includes(tenant.role),
      enabled: preference?.enabled ?? false,
      weeklyDigest: preference?.digestEnabled ?? false,
      nextDigestAt: preference?.nextDigestAt ?? null,
      email: preference?.email ?? null,
    };
  }
  @Put("preferences") @RequireRoles("owner", "admin", "editor") async update(
    @CurrentTenant() tenant: TenantContext,
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    const input = parseWithZod(
      z
        .object({
          enabled: z.boolean().optional(),
          weeklyDigest: z.boolean().optional(),
        })
        .strict()
        .refine(
          (value) =>
            value.enabled !== undefined || value.weeklyDigest !== undefined,
        ),
      body,
    );
    const email = z.email().safeParse(req.auth?.email);
    if (!email.success)
      throw new BadRequestException("A signed-in email address is required");
    const nextDigest = new Date();
    nextDigest.setUTCHours(9, 0, 0, 0);
    nextDigest.setUTCDate(
      nextDigest.getUTCDate() + ((8 - nextDigest.getUTCDay()) % 7),
    );
    if (nextDigest <= new Date())
      nextDigest.setUTCDate(nextDigest.getUTCDate() + 7);
    return this.prisma.$transaction(async (tx) => {
      const preference = await tx.notificationPreference.upsert({
        where: {
          workspaceId_userId: {
            workspaceId: tenant.workspaceId,
            userId: tenant.userId,
          },
        },
        create: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          userId: tenant.userId,
          email: email.data,
          enabled: input.enabled ?? false,
          digestEnabled: input.weeklyDigest ?? false,
          nextDigestAt: input.weeklyDigest ? nextDigest : null,
        },
        update: {
          email: email.data,
          ...(input.enabled === undefined ? {} : { enabled: input.enabled }),
          ...(input.weeklyDigest === undefined
            ? {}
            : {
                digestEnabled: input.weeklyDigest,
                nextDigestAt: input.weeklyDigest ? nextDigest : null,
              }),
          tokenVersion: { increment: 1 },
        },
      });
      if (input.enabled === false || input.weeklyDigest === false)
        await tx.notificationOutbox.updateMany({
          where: {
            workspaceId: tenant.workspaceId,
            preferenceId: preference.id,
            kind: {
              in: [
                ...(input.enabled === false ? ["lead"] : []),
                ...(input.weeklyDigest === false ? ["weekly_digest"] : []),
              ],
            },
            status: { in: ["pending", "retry", "queued"] },
          },
          data: { status: "cancelled" },
        });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "notification.preference_updated",
          entityType: "notification",
          summary: "Updated email notification preferences",
          metadata: {
            leadEnabled: preference.enabled,
            weeklyDigest: preference.digestEnabled,
          },
        },
      });
      return {
        deliveryMode:
          process.env.NOTIFICATION_DELIVERY_MODE ??
          (process.env.NODE_ENV === "production" ? "resend" : "capture"),
        canViewDeliveries: ["owner", "admin"].includes(tenant.role),
        enabled: preference.enabled,
        weeklyDigest: preference.digestEnabled,
        nextDigestAt: preference.nextDigestAt,
        email: preference.email,
      };
    });
  }
  @Get("deliveries") @RequireRoles("owner", "admin") async deliveries(
    @CurrentTenant() tenant: TenantContext,
  ) {
    return {
      items: await this.prisma.notificationOutbox.findMany({
        where: { workspaceId: tenant.workspaceId },
        select: {
          id: true,
          leadId: true,
          kind: true,
          status: true,
          attempts: true,
          createdAt: true,
          deliveredAt: true,
          errorCode: true,
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
      }),
    };
  }
}
@Controller("public/notifications")
export class UnsubscribeController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  @Post("unsubscribe")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async unsubscribe(@Query("token") raw: string) {
    let token;
    try {
      token = readUnsubscribeToken(raw ?? "");
    } catch {
      throw new BadRequestException(
        "This unsubscribe link is invalid or expired. Use notification settings instead.",
      );
    }
    const result = await this.prisma.$transaction((tx) =>
      tx.$queryRaw<{ unsubscribed: boolean }[]>(
        Prisma.sql`SELECT buildkit_private.unsubscribe_channel(${token.id}::uuid,${token.version}::integer,${token.channel}::text) AS unsubscribed`,
      ),
    );
    if (!result[0]?.unsubscribed)
      throw new BadRequestException(
        "This link is outdated. Update your current notification preferences after signing in.",
      );

    return { unsubscribed: true };
  }
}
