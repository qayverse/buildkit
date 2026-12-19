import { findSystemTemplate } from "../discovery/template-catalogue";
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedPrincipal } from "../auth/auth.types";
import { RedisService } from "../infrastructure/redis.service";
import { JobsService } from "../infrastructure/jobs.service";
const RecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.enum(["active", "suspended", "degraded", "inactive"]),
  detail: z.string(),
  updatedAt: z.string(),
  revision: z.string(),
});
const View = z.object({
  authorized: z.literal(true),
  mfa: z.literal(true),
  scope: z.uuid(),
  role: z.enum(["support", "operator"]),
  scopeReason: z.string(),
  expiresAt: z.string(),
  revision: z.string(),
  users: z.array(RecordSchema).max(200),
  workspaces: z.array(RecordSchema).max(50),
  subscriptions: z.array(RecordSchema).max(50),
  templates: z.array(RecordSchema).max(50),
  services: z.array(RecordSchema),
  audit: z
    .array(
      z.object({
        id: z.string(),
        actor: z.string(),
        action: z.string(),
        scope: z.string(),
        at: z.string(),
      }),
    )
    .max(100),
  metrics: z.array(
    z.object({ label: z.string(), value: z.number(), unit: z.string() }),
  ),
  usage: z.object({
    requests: z.number(),
    failures: z.number(),
    inputTokens: z.number().nullable(),
    outputTokens: z.number().nullable(),
    estimatedCostMicros: z.number().nullable(),
    unmetered: z.number(),
  }),
  delivery: z.object({ pending: z.number(), failed: z.number() }),
  deliveryFailures: z.array(RecordSchema),
});
type Command = {
  collection: string;
  id: string;
  action: string;
  reason: string;
  scope: string;
  revision: string;
  operationId: string;
};
@Injectable()
export class AdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}
  private async execute(
    principal: AuthenticatedPrincipal,
    scope: string | undefined,
    command?: Command,
  ) {
    // Context is enabled only inside this transaction, never for normal tenant routes.
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.user_id',${principal.userId},true),set_config('app.platform_mfa',${principal.assuranceLevel === "aal2" ? "true" : "false"},true),set_config('app.platform_scope',${scope ?? ""},true)`;
      const rows = command
        ? await tx.$queryRaw<
            { value: unknown }[]
          >`SELECT buildkit_private.admin_action(${JSON.stringify(command)}::jsonb) AS value`
        : await tx.$queryRaw<
            { value: unknown }[]
          >`SELECT buildkit_private.admin_view() AS value`;
      return rows[0]?.value;
    });
  }
  private check(value: unknown) {
    const failed = z.object({ error: z.string() }).safeParse(value);
    if (failed.success) {
      if (
        ["RECORD_CONFLICT", "IDEMPOTENCY_CONFLICT"].includes(failed.data.error)
      )
        throw new ConflictException({
          code: failed.data.error,
          message: "Record or operation changed. Reload and review again.",
        });
      throw new ForbiddenException({
        code: failed.data.error,
        message:
          "MFA, platform permission and a current support grant are required for this action.",
      });
    }
  }
  async change(principal: AuthenticatedPrincipal, command: Command) {
    const result = await this.execute(principal, command.scope, command);
    this.check(result);
    return this.view(principal, command.scope);
  }
  async view(principal: AuthenticatedPrincipal, scope?: string) {
    const raw = await this.execute(principal, scope);
    this.check(raw);
    const data = View.parse(raw);
    data.templates = data.templates.map((record) => {
      const template = findSystemTemplate(record.id);
      return template
        ? {
            ...record,
            name: template.title,
            detail: `Version ${template.version} � ${template.description} Existing tools are preserved.`,
          }
        : record;
    });
    const now = new Date().toISOString();
    data.metrics = [
      {
        label: "AI requests · last 30 days",
        value: data.usage.requests,
        unit: "requests",
      },
      {
        label: "AI failures · last 30 days",
        value: data.usage.failures,
        unit: "requests",
      },
      {
        label: "Unmetered AI requests",
        value: data.usage.unmetered,
        unit: "requests",
      },
      {
        label: "Pending notifications",
        value: data.delivery.pending,
        unit: "deliveries",
      },
      {
        label: "Failed notifications",
        value: data.delivery.failed,
        unit: "deliveries",
      },
    ];
    if (data.usage.inputTokens !== null)
      data.metrics.push({
        label: "Recorded input tokens",
        value: data.usage.inputTokens,
        unit: "tokens",
      });
    if (data.usage.outputTokens !== null)
      data.metrics.push({
        label: "Recorded output tokens",
        value: data.usage.outputTokens,
        unit: "tokens",
      });
    if (data.usage.estimatedCostMicros !== null)
      data.metrics.push({
        label: "Estimated AI cost · configured rates",
        value: data.usage.estimatedCostMicros / 1000000,
        unit: "USD (not an invoice)",
      });
    data.services = [
      {
        id: "database",
        name: "PostgreSQL",
        status: "active",
        detail: "Scoped query succeeded",
        updatedAt: now,
        revision: now,
      },
      {
        id: "ai",
        name: "AI provider",
        status: data.usage.failures > 0 ? "degraded" : "inactive",
        detail: data.usage.requests
          ? "Observed 30-day scoped history; no synthetic paid probe"
          : "No scoped activity recorded; provider health unverified",
        updatedAt: now,
        revision: now,
      },
      ...data.deliveryFailures,
    ];
    if (data.role === "operator") {
      try {
        await (await this.redis.ready()).ping();
        data.services.push({
          id: "redis",
          name: "Redis",
          status: "active",
          detail: "PING succeeded",
          updatedAt: now,
          revision: now,
        });
      } catch {
        data.services.push({
          id: "redis",
          name: "Redis",
          status: "degraded",
          detail: "Unavailable; rate-limited requests fail closed",
          updatedAt: now,
          revision: now,
        });
      }
      try {
        const queue = await this.jobs.inspect();
        data.metrics.push(...queue.metrics);
        data.services.push(...queue.records);
      } catch {
        data.services.push({
          id: "queue",
          name: "Background queue",
          status: "degraded",
          detail: "Queue inspection unavailable",
          updatedAt: now,
          revision: now,
        });
      }
    }
    return data;
  }
}
