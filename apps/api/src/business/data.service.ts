import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Client } from "pg";
import { randomBytes, randomUUID } from "node:crypto";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { PrivateUploadStore } from "../authoring/private-upload.store";
import type { TenantContext } from "../tenancy/tenant-context";
import { capabilityError, tokenHash } from "./team.service";
const EXPORT_TABLES = [
  "business_profiles",
  "business_profile_versions",
  "memberships",
  "discovery_sessions",
  "widgets",
  "widget_versions",
  "preview_tokens",
  "client_approval_requests",
  "rate_cards",
  "rate_card_versions",
  "document_upload_jobs",
  "ai_usage_events",
  "workspace_events",
  "analytics_events",
  "leads",
  "lead_notes",
  "notification_preferences",
  "notification_outbox",
  "team_invitations",
  "webhook_endpoints",
  "webhook_deliveries",
  "billing_subscriptions",
  "billing_operations",
  "billing_invoices",
  "billing_usage",
  "billing_webhook_receipts",
  "local_billing_states",
] as const;
const PRIVATE_FIELDS = new Set([
  "token_hash",
  "token_encrypted",
  "secret_encrypted",
  "lease_token",
  "lease_expires_at",
  "idempotency_key",
]);
@Injectable()
export class DataService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PrivateUploadStore) private readonly uploads: PrivateUploadStore,
  ) {}
  async request(userId: string, workspaceId?: string) {
    await this.prisma.dataDeletionRequest.updateMany({
      where: {
        userId,
        status: "pending",
        scope: workspaceId ? "workspace" : "account",
        ...(workspaceId ? { workspaceId } : {}),
      },
      data: { status: "cancelled", tokenHash: "" },
    });
    const raw = randomBytes(32).toString("hex");
    const row = await this.prisma.dataDeletionRequest.create({
      data: {
        id: randomUUID(),
        userId,
        workspaceId,
        scope: workspaceId ? "workspace" : "account",
        tokenHash: tokenHash(raw),
        expiresAt: new Date(Date.now() + 15 * 60000),
      },
    });
    return { id: row.id, token: raw, expiresAt: row.expiresAt };
  }
  async confirm(
    userId: string,
    id: string,
    token: string,
    confirmation: string,
  ) {
    const exists = await this.prisma.dataDeletionRequest.findFirst({
      where: { id, userId },
    });
    if (!exists) throw new NotFoundException("Deletion request not found");
    try {
      const rows = await this.prisma.$transaction((tx) =>
        tx.$queryRaw<{ status: string }[]>(
          Prisma.sql`SELECT buildkit_private.confirm_data_deletion(${id}::uuid,${tokenHash(token)},${confirmation}) AS status`,
        ),
      );
      return { id, status: rows[0]?.status };
    } catch (error) {
      capabilityError(error);
    }
  }
  async status(userId: string, id: string) {
    const row = await this.prisma.dataDeletionRequest.findFirst({
      where: { id, userId },
      select: {
        id: true,
        scope: true,
        status: true,
        attempts: true,
        createdAt: true,
        completedAt: true,
      },
    });
    if (!row) throw new NotFoundException("Deletion request not found");
    return row;
  }
  async export(tenant: TenantContext, res: Response) {
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 3000,
    });
    const deadline = Date.now() + 60000;
    let size = 0;
    const abort = () => {
      void client.end().catch(() => {});
    };
    const timer = setTimeout(abort, 60000);
    res.once("close", abort);
    try {
      await client.connect();
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await client.query("SET LOCAL statement_timeout='10s'");
      await client.query(
        "SELECT set_config('app.user_id',$1,true),set_config('app.workspace_id',$2,true)",
        [tenant.userId, tenant.workspaceId],
      );
      const workspace = await client.query(
        "SELECT id,name,slug,status,plan_tier,created_at FROM workspaces WHERE id=$1 AND buildkit_private.member_role(id)='owner'",
        [tenant.workspaceId],
      );
      if (!workspace.rows[0])
        throw new NotFoundException("Owner workspace not found");
      res.setHeader("Content-Type", "application/x-ndjson");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="buildkit-workspace.ndjson"',
      );
      res.setHeader("Cache-Control", "no-store");
      async function emit(value: unknown) {
        if (Date.now() > deadline || res.destroyed)
          throw Error("EXPORT_CANCELLED");
        const line = JSON.stringify(value) + "\n";
        size += Buffer.byteLength(line);
        if (size > 128 * 1024 * 1024)
          throw new BadRequestException(
            "Export exceeds the 128 MB synchronous export limit",
          );
        if (!res.write(line))
          await new Promise<void>((resolve, reject) => {
            const cleanup = () => {
              res.off("drain", drained);
              res.off("close", closed);
            };
            const drained = () => {
              cleanup();
              resolve();
            };
            const closed = () => {
              cleanup();
              reject(Error("EXPORT_CANCELLED"));
            };
            res.once("drain", drained);
            res.once("close", closed);
          });
      }
      await emit({
        type: "manifest",
        version: 1,
        workspace: workspace.rows[0],
        createdAt: new Date().toISOString(),
        secretFieldsExcluded: [...PRIVATE_FIELDS],
      });
      for (const table of EXPORT_TABLES) {
        let cursor = "00000000-0000-0000-0000-000000000000";
        while (true) {
          // Table names are the fixed allowlist above; identifiers never come from requests.
          const page = await client.query<Record<string, unknown>>(
            "SELECT * FROM " +
              table +
              " WHERE workspace_id=$1 AND id>$2::uuid ORDER BY id LIMIT 250",
            [tenant.workspaceId, cursor],
          );
          for (const raw of page.rows) {
            const clean = Object.fromEntries(
              Object.entries(raw).filter(([key]) => !PRIVATE_FIELDS.has(key)),
            );
            await emit({ type: "record", table, data: clean });
            if (
              table === "document_upload_jobs" &&
              (await this.uploads.exists(String(raw.storage_key)))
            ) {
              const key = String(raw.storage_key);
              const bytes = await this.uploads.read(key);
              await emit({
                type: "file",
                key,
                encoding: "base64",
                data: bytes.toString("base64"),
              });
            }
          }
          if (page.rows.length < 250) break;
          cursor = String(page.rows[page.rows.length - 1]?.id);
        }
      }
      await client.query("COMMIT");
      await this.prisma.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "workspace.exported",
          entityType: "workspace",
          summary: "Exported workspace records and uploaded documents",
        },
      });
      await emit({ type: "complete", workspaceId: tenant.workspaceId });
      res.end();
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      if (res.headersSent) {
        res.destroy();
        return;
      }
      throw error;
    } finally {
      clearTimeout(timer);
      res.off("close", abort);
      await client.end().catch(() => {});
    }
  }
}
