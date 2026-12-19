import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes, randomUUID } from "node:crypto";
import type { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";
import { HookInput } from "./contracts";
import { isSlack, maskedSlack, protectWebhook, deliveryUrl } from "./slack";
import { encryptSecret } from "./secrets";
import {
  localHooksAllowed,
  resolveWebhook,
  webhookUrl,
} from "./webhook-transport";
@Injectable()
export class WebhookService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async list(tenant: TenantContext) {
    return {
      allowLocal: localHooksAllowed(),
      items: (
        await this.prisma.webhookEndpoint.findMany({
          where: { workspaceId: tenant.workspaceId },
          select: {
            id: true,
            url: true,
            events: true,
            enabled: true,
            revision: true,
            secretHint: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      ).map((item) =>
        isSlack(item.url) ? { ...item, url: maskedSlack } : item,
      ),
    };
  }
  async save(
    tenant: TenantContext,
    input: z.infer<typeof HookInput>,
    id?: string,
    header?: string,
  ) {
    let endpoint = input.url;
    if (endpoint === maskedSlack) {
      if (!id) throw new BadRequestException("Provide a Slack webhook URL.");
      const existing = await this.prisma.webhookEndpoint.findFirst({
        where: { workspaceId: tenant.workspaceId, id },
        select: { url: true },
      });
      if (!existing || !isSlack(existing.url))
        throw new NotFoundException("Webhook not found");
      endpoint = deliveryUrl(existing.url);
    }
    webhookUrl(endpoint);
    const storedUrl = protectWebhook(endpoint);
    if (input.enabled) await resolveWebhook(endpoint);
    const creating = !id;
    const secret = randomBytes(32).toString("hex");
    return this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      if (id) {
        const changed = await tx.webhookEndpoint.updateMany({
          where: {
            id,
            workspaceId: tenant.workspaceId,
            revision: parseIfMatchRevision(header),
          },
          data: {
            url: storedUrl,
            events: input.events,
            enabled: input.enabled,
            revision: { increment: 1 },
          },
        });
        if (!changed.count)
          throw new ConflictException(
            "This webhook changed. Refresh integration settings.",
          );
        if (!input.enabled)
          await tx.webhookDelivery.updateMany({
            where: {
              endpointId: id,
              workspaceId: tenant.workspaceId,
              status: { in: ["pending", "retry", "queued"] },
            },
            data: { status: "cancelled" },
          });
      } else {
        const count = await tx.webhookEndpoint.count({
          where: { workspaceId: tenant.workspaceId },
        });
        if (count >= 5)
          throw new BadRequestException(
            "A workspace supports up to five webhook endpoints",
          );
        id = randomUUID();
        await tx.webhookEndpoint.create({
          data: {
            id,
            workspaceId: tenant.workspaceId,
            url: storedUrl,
            events: input.events,
            enabled: input.enabled,
            secretEncrypted: encryptSecret(secret, "webhook-secret"),
            secretHint: secret.slice(-4),
          },
        });
      }
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "webhook.updated",
          entityType: "webhook",
          entityId: id,
          summary: "Updated webhook integration",
        },
      });
      return { id, ...(creating ? { secret } : {}) };
    });
  }
  async rotate(tenant: TenantContext, id: string, header: string | undefined) {
    const secret = randomBytes(32).toString("hex");
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.webhookEndpoint.updateMany({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision: parseIfMatchRevision(header),
        },
        data: {
          secretEncrypted: encryptSecret(secret, "webhook-secret"),
          secretHint: secret.slice(-4),
          revision: { increment: 1 },
        },
      });
      if (!changed.count)
        throw new ConflictException(
          "This webhook changed. Refresh before rotating its key.",
        );
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "webhook.secret_rotated",
          entityType: "webhook",
          entityId: id,
          summary: "Rotated a webhook signing key",
        },
      });
      return { id, secret };
    });
  }
  async remove(tenant: TenantContext, id: string, header: string | undefined) {
    return this.prisma.$transaction(async (tx) => {
      const endpoint = await tx.webhookEndpoint.findFirst({
        where: {
          id,
          workspaceId: tenant.workspaceId,
          revision: parseIfMatchRevision(header),
        },
      });
      if (!endpoint)
        throw new ConflictException("This webhook changed or was removed.");
      await tx.webhookDelivery.deleteMany({
        where: { workspaceId: tenant.workspaceId, endpointId: id },
      });
      await tx.webhookEndpoint.deleteMany({
        where: {
          workspaceId: tenant.workspaceId,
          id,
          revision: endpoint.revision,
        },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "webhook.removed",
          entityType: "webhook",
          entityId: id,
          summary: "Removed a webhook integration",
        },
      });
      return { id, deleted: true };
    });
  }
  async deliveries(tenant: TenantContext, id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, workspaceId: tenant.workspaceId },
    });
    if (!endpoint) throw new NotFoundException("Webhook not found");
    return {
      items: await this.prisma.webhookDelivery.findMany({
        where: { workspaceId: tenant.workspaceId, endpointId: id },
        select: {
          id: true,
          eventId: true,
          status: true,
          attempts: true,
          httpStatus: true,
          createdAt: true,
          deliveredAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    };
  }
  async test(tenant: TenantContext, id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, workspaceId: tenant.workspaceId, enabled: true },
    });
    if (!endpoint)
      throw new NotFoundException("Enable this webhook before sending a test");
    const eventId = randomUUID(),
      deliveryId = randomUUID();
    await this.prisma.webhookDelivery.create({
      data: {
        id: deliveryId,
        workspaceId: tenant.workspaceId,
        endpointId: id,
        eventId,
        payload: {
          eventId,
          type: "webhook.test",
          workspaceId: tenant.workspaceId,
          occurredAt: new Date().toISOString(),
          resource: { id: tenant.workspaceId, type: "workspace" },
        },
      },
    });
    return { id: deliveryId, status: "pending" };
  }
}
