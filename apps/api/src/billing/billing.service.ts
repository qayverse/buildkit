import { requirePayments } from "./demo";
import { workspaceLimits } from "./workspace-quota";
import { PolarAdapter, billingMode, verifyPolar } from "./polar.adapter";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Response } from "express";
import { Prisma } from "@prisma/client";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { PrismaService } from "../prisma/prisma.service";
import { databaseIdentity, emptyIdentity } from "../prisma/database-context";
import type { TenantContext } from "../tenancy/tenant-context";
import { parseIfMatchRevision } from "../workspaces/workspaces.service";
import {
  BillingInput,
  BillingEvent,
  Catalogue,
  Snapshot,
  Tier,
  monthlyWindow,
  type SubscriptionSnapshot,
} from "./contracts";
import { EntitlementsService } from "./entitlements.service";
import {
  localBilling,
  requireLocalBilling,
  signBilling,
  verifyBilling,
} from "./signature";
type Command = z.infer<typeof BillingInput>;
const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
@Injectable()
export class BillingService {
  constructor(
    @Inject(PolarAdapter) private readonly polar: PolarAdapter,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EntitlementsService)
    private readonly entitlements: EntitlementsService,
  ) {}
  async ensure(tenant: TenantContext) {
    const row = await this.prisma.billingSubscription.upsert({
      where: { workspaceId: tenant.workspaceId },
      create: {
        id: randomUUID(),
        workspaceId: tenant.workspaceId,
        provider: billingMode(),
        subscriptionRef: localBilling() ? "local_" + randomUUID() : null,
      },
      update: {},
    });
    const mode = billingMode();
    if (mode !== "unconfigured" && row.provider !== mode) {
      if (row.providerVersion > 0)
        throw new ConflictException(
          "Sandbox and hosted subscriptions cannot be switched implicitly. Use the correct environment.",
        );
      const changed = await this.prisma.billingSubscription.updateMany({
        where: { id: row.id, revision: row.revision, providerVersion: 0 },
        data: {
          provider: mode,
          subscriptionRef: mode === "local" ? "local_" + randomUUID() : null,
          revision: { increment: 1 },
        },
      });
      if (!changed.count)
        throw new ConflictException(
          "Billing configuration changed. Reload billing.",
        );
      return this.prisma.billingSubscription.findUniqueOrThrow({
        where: { id: row.id },
      });
    }
    return row;
  }
  async overview(tenant: TenantContext) {
    const current = await this.ensure(tenant),
      access = await this.entitlements.read(tenant.workspaceId);
    const plans = Catalogue.parse(
      (
        await this.prisma.billingPlan.findMany({
          orderBy: { monthly: "asc" },
          take: 5,
        })
      ).map(
        ({
          id,
          name,
          description,
          currency,
          monthly,
          yearly,
          features,
          limits,
        }) => ({
          id,
          name,
          description,
          currency,
          monthly,
          yearly,
          features,
          limits,
        }),
      ),
    );
    const { start, end } = monthlyWindow();
    const [widgets, published, seats, pending, ai, leads, invoices, events] =
      await Promise.all([
        this.prisma.widget.count({
          where: {
            workspaceId: tenant.workspaceId,
            deletedAt: null,
            status: { not: "archived" },
          },
        }),
        this.prisma.widget.count({
          where: {
            workspaceId: tenant.workspaceId,
            deletedAt: null,
            status: "published",
          },
        }),
        this.prisma.membership.count({
          where: { workspaceId: tenant.workspaceId, status: "active" },
        }),
        this.prisma.teamInvitation.count({
          where: {
            workspaceId: tenant.workspaceId,
            status: "pending",
            expiresAt: { gt: new Date() },
          },
        }),
        this.prisma.aiUsageEvent.aggregate({
          where: {
            workspaceId: tenant.workspaceId,
            status: "succeeded",
            createdAt: { gte: start },
          },
          _sum: { creditsUsed: true },
        }),
        this.prisma.billingUsage.findUnique({
          where: {
            workspaceId_periodStart_metric: {
              workspaceId: tenant.workspaceId,
              periodStart: start,
              metric: "leads",
            },
          },
        }),
        this.prisma.billingInvoice.findMany({
          where: { workspaceId: tenant.workspaceId },
          orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
          take: 100,
        }),
        this.prisma.billingWebhookReceipt.findMany({
          where: { workspaceId: tenant.workspaceId },
          orderBy: { processedAt: "desc" },
          take: 20,
          select: { eventRef: true, status: true, processedAt: true },
        }),
      ]);
    const status =
      access.planId === "free"
        ? ["past_due", "unpaid"].includes(current.status)
          ? "past_due"
          : "free"
        : ["past_due", "unpaid"].includes(current.status)
          ? "past_due"
          : current.cancelAtPeriodEnd
            ? "canceling"
            : "active";
    return {
      demo: access.demo,
      planId: access.planId,
      subscribedPlanId: current.planId,
      status,
      interval: current.interval,
      periodEnd: current.currentPeriodEnd?.toISOString(),
      pendingPlanId: current.pendingPlanId,
      graceEndsAt: current.graceEndsAt?.toISOString(),
      plans: plans.map((plan) => {
        const count = workspaceLimits[plan.id];
        return {
          ...plan,
          features: [
            count +
              " owned workspace" +
              (count === 1 ? "" : "s") +
              " per account",
            ...plan.features,
          ],
        };
      }),
      limits: access.limits,
      usage: [
        { label: "Saved tools", used: widgets, limit: access.limits.widgets },
        {
          label: "Published tools",
          used: published,
          limit: access.limits.published,
        },
        {
          label: "AI credits",
          used: ai._sum.creditsUsed ?? 0,
          limit: access.limits.aiCredits,
        },
        {
          label: "Inquiries",
          used: leads?.quantity ?? 0,
          limit: access.limits.leads,
        },
        {
          label: "Team seats",
          used: seats + pending,
          limit: access.limits.seats,
        },
      ],
      usageResetsAt: end.toISOString(),
      invoices: invoices.map((i) => ({
        id: i.id,
        date: i.issuedAt.toISOString(),
        amount: i.amount,
        currency: i.currency,
        status: i.status,
        url: undefined,
      })),
      events,
      revision: '"' + current.revision + '"',
      mode: billingMode(),
      pricingNotice: localBilling()
        ? "Local sandbox — test prices and limits only. No real charges."
        : billingMode() === "polar"
          ? "Secure billing by Polar. Final taxes and totals are confirmed at checkout."
          : "Configure Polar credentials to enable hosted checkout.",
    };
  }
  async command(
    tenant: TenantContext,
    input: Command,
    key: string,
    header: string | undefined,
  ) {
    if (input.action !== "cancel") await this.prisma.$transaction(requirePayments);
    if (
      input.planId === "white_label" &&
      ["checkout", "downgrade"].includes(input.action)
    )
      throw new BadRequestException(
        "White-label pricing is available by request only.",
      );
    if (billingMode() === "unconfigured")
      throw new ServiceUnavailableException(
        "Configure Polar credentials or explicitly select the local sandbox",
      );
    z.uuid().parse(key);
    const expected = parseIfMatchRevision(header);
    if (
      input.returnPath &&
      input.returnPath !== "/billing?workspace=" + tenant.workspaceId
    )
      throw new BadRequestException("Use this workspace billing return path");
    if (["checkout", "downgrade"].includes(input.action) && !input.planId)
      throw new BadRequestException("Choose a plan");
    const requestHash = hash(
      JSON.stringify({
        user: tenant.userId,
        action: input.action,
        planId: input.planId ?? null,
        interval: input.interval,
        expected,
      }),
    );
    const operation = await this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const existing = await tx.billingOperation.findUnique({
        where: {
          workspaceId_idempotencyKey: {
            workspaceId: tenant.workspaceId,
            idempotencyKey: key,
          },
        },
      });
      if (existing) {
        if (
          existing.userId !== tenant.userId ||
          existing.requestHash !== requestHash
        )
          throw new ConflictException(
            "This billing idempotency key belongs to another request",
          );
        if (existing.expiresAt < new Date())
          throw new ConflictException(
            "Billing session expired. Start a fresh request.",
          );
        return {
          localSessionId: existing.id,
          mode: "local",
          status: existing.status,
        };
      }
      const current = await this.ensure(tenant);
      if (current.revision !== expected)
        throw new ConflictException("Subscription changed. Reload billing.");
      if (
        input.action === "resume" &&
        !current.cancelAtPeriodEnd &&
        !current.pendingPlanId
      )
        throw new ConflictException("There is no scheduled change to undo");
      if (input.action === "cancel" && current.planId === "free")
        throw new ConflictException("The Free plan does not need cancellation");
      if (
        input.planId &&
        !(await tx.billingPlan.findUnique({ where: { id: input.planId } }))
      )
        throw new BadRequestException("Unknown plan");
      const id = randomUUID();
      await tx.billingOperation.create({
        data: {
          id,
          workspaceId: tenant.workspaceId,
          userId: tenant.userId,
          idempotencyKey: key,
          requestHash,
          action: input.action,
          payload: { ...input, expectedRevision: expected },
          expiresAt: new Date(Date.now() + 30 * 60000),
        },
      });
      await tx.workspaceEvent.create({
        data: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          actorUserId: tenant.userId,
          action: "billing.session_created",
          entityType: "billing",
          entityId: id,
          summary: "Created a local billing session",
          metadata: { action: input.action, planId: input.planId ?? null },
        },
      });
      return { localSessionId: id, mode: "local", status: "created" };
    });
    if (billingMode() === "polar")
      return this.hostedDestination(tenant, operation.localSessionId);
    return operation;
  }
  async session(tenant: TenantContext, id: string) {
    requireLocalBilling();
    await this.prisma.$transaction(requirePayments);
    const row = await this.prisma.billingOperation.findFirst({
      where: { id, workspaceId: tenant.workspaceId },
    });
    if (!row || row.expiresAt < new Date())
      throw new NotFoundException("Billing session unavailable or expired");
    const { expectedRevision, ...input } = z
      .object({
        ...BillingInput.shape,
        expectedRevision: z.number().int().positive(),
      })
      .parse(row.payload);
    return {
      id: row.id,
      status: row.status,
      ...input,
      revision: expectedRevision,
      expiresAt: row.expiresAt,
      mode: "local",
      subscription: await this.overview(tenant),
    };
  }
  async settle(
    tenant: TenantContext,
    id: string,
    outcome: "success" | "failure" | "cancel" | "advance-period",
  ) {
    requireLocalBilling();
    await this.prisma.$transaction(requirePayments);
    return this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const op = await tx.billingOperation.findFirst({
        where: { id, workspaceId: tenant.workspaceId },
      });
      if (!op) throw new NotFoundException("Session not found");
      if (op.status !== "created")
        return { status: op.status, billing: await this.overview(tenant) };
      if (op.expiresAt < new Date())
        throw new ConflictException("Billing session expired");
      const input = z
        .object({
          ...BillingInput.shape,
          expectedRevision: z.number().int().positive(),
        })
        .parse(op.payload);
      const current = await this.ensure(tenant);
      if (current.revision !== input.expectedRevision)
        throw new ConflictException(
          "Subscription changed. Reopen billing before continuing.",
        );
      if (outcome === "cancel") {
        await tx.billingOperation.update({
          where: { id },
          data: { status: "cancelled" },
        });
        return { status: "cancelled", billing: await this.overview(tenant) };
      }
      const stored = await tx.localBillingState.findUnique({
        where: { workspaceId: tenant.workspaceId },
      });
      const now = new Date(),
        end = new Date(now);
      if (input.interval === "yearly")
        end.setUTCFullYear(end.getUTCFullYear() + 1);
      else end.setUTCMonth(end.getUTCMonth() + 1);
      let state: SubscriptionSnapshot = stored
        ? Snapshot.parse(stored.snapshot)
        : {
            reference: current.subscriptionRef ?? "local_" + randomUUID(),
            customerRef: "customer_" + tenant.workspaceId,
            planId: "free",
            interval: input.interval,
            status: "active",
            periodStart: now.toISOString(),
            periodEnd: end.toISOString(),
            cancelAtPeriodEnd: false,
            pendingPlanId: null,
            graceEndsAt: null,
            version: 0,
          };
      state = { ...state, version: state.version + 1 };
      let type: "subscription.updated" | "invoice.paid" | "invoice.failed" =
        "subscription.updated";
      const plan = input.planId
        ? await tx.billingPlan.findUnique({ where: { id: input.planId } })
        : null;
      if (input.action === "cancel") {
        state.cancelAtPeriodEnd = true;
        state.pendingPlanId = null;
      } else if (input.action === "resume") {
        state.cancelAtPeriodEnd = false;
        state.pendingPlanId = null;
      } else if (outcome === "advance-period") {
        if (!stored)
          throw new ConflictException(
            "Start a paid sandbox subscription first",
          );
        state.planId = state.cancelAtPeriodEnd
          ? "free"
          : (state.pendingPlanId ?? state.planId);
        state.cancelAtPeriodEnd = false;
        state.pendingPlanId = null;
        state.status = state.planId === "free" ? "canceled" : "active";
        state.periodStart = now.toISOString();
        state.periodEnd = end.toISOString();
        state.graceEndsAt = null;
      } else if (outcome === "failure") {
        if (
          current.providerVersion > 0 &&
          current.planId !== "free" &&
          ["active", "past_due"].includes(current.status)
        ) {
          state.status = "past_due";
          state.graceEndsAt = new Date(Date.now() + 3 * 86400000).toISOString();
        } else {
          state.planId = plan?.id ?? state.planId;
          state.status = "unpaid";
          state.graceEndsAt = null;
        }
        type = "invoice.failed";
      } else if (input.action === "payment-recovery") {
        state.status = "active";
        state.graceEndsAt = null;
        type = "invoice.paid";
      } else if (plan && ["checkout", "downgrade"].includes(input.action)) {
        if (
          stored &&
          state.planId !== "free" &&
          Tier.options.indexOf(plan.id) < Tier.options.indexOf(state.planId)
        ) {
          state.pendingPlanId = plan.id;
        } else {
          state = {
            ...state,
            planId: plan.id,
            interval: input.interval,
            status: plan.id === "free" ? "canceled" : "active",
            cancelAtPeriodEnd: false,
            pendingPlanId: null,
            graceEndsAt: null,
            periodStart: now.toISOString(),
            periodEnd: end.toISOString(),
          };
          type = "invoice.paid";
        }
      }
      const parsed = Snapshot.parse(state);
      await tx.localBillingState.upsert({
        where: { workspaceId: tenant.workspaceId },
        create: {
          id: randomUUID(),
          workspaceId: tenant.workspaceId,
          reference: parsed.reference,
          snapshot: parsed,
        },
        update: { snapshot: parsed },
      });
      if (!current.subscriptionRef)
        await tx.billingSubscription.update({
          where: { workspaceId: tenant.workspaceId },
          data: { subscriptionRef: parsed.reference },
        });
      if (type !== "subscription.updated") {
        const paidPlan = await tx.billingPlan.findUnique({
          where: { id: parsed.planId },
        });
        const amount = paidPlan
          ? parsed.interval === "yearly"
            ? paidPlan.yearly
            : paidPlan.monthly
          : 0;
        await tx.billingInvoice.create({
          data: {
            id: randomUUID(),
            workspaceId: tenant.workspaceId,
            providerRef: "local_invoice_" + id,
            amount,
            currency: paidPlan?.currency ?? "USD",
            status: type === "invoice.paid" ? "paid" : "open",
            planId: parsed.planId,
            interval: parsed.interval,
          },
        });
        if (type === "invoice.paid")
          await tx.billingInvoice.updateMany({
            where: { workspaceId: tenant.workspaceId, status: "open" },
            data: { status: "paid" },
          });
      }
      const raw = Buffer.from(
        JSON.stringify({
          id: randomUUID(),
          reference: parsed.reference,
          type,
          created: Math.floor(Date.now() / 1000),
        }),
      );
      await this.webhook("local", raw, signBilling(raw));
      await tx.billingOperation.update({
        where: { id },
        data: { status: "completed" },
      });
      return { status: "completed", billing: await this.overview(tenant) };
    });
  }
  async invoice(tenant: TenantContext, id: string, res: Response) {
    const row = await this.prisma.billingInvoice.findFirst({
      where: { id, workspaceId: tenant.workspaceId },
    });
    if (!row) throw new NotFoundException("Invoice not found");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="buildkit-local-invoice.txt"',
    );
    res.send(
      [
        "BuildKit local sandbox invoice — not a tax document",
        "Reference: " + row.id,
        "Date: " + row.issuedAt.toISOString(),
        "Plan: " + row.planId,
        "Amount: " + row.currency + " " + (row.amount / 100).toFixed(2),
        "Status: " + row.status,
        "No real payment was collected.",
      ].join("\n"),
    );
  }
  async webhook(
    provider: string,
    raw: Buffer,
    signature: string,
    headers: Record<string, string> = {},
  ) {
    if (provider === "polar") {
      if (billingMode() !== "polar")
        throw new ServiceUnavailableException("Polar is not configured");
      const eventId = verifyPolar(raw, headers);
      const previous = await this.prisma.$transaction((tx) =>
        tx.$queryRaw<{ payloadHash: string }[]>(
          Prisma.sql`SELECT * FROM buildkit_private.billing_receipt(${provider},${eventId})`,
        ),
      );
      if (previous[0]) {
        if (previous[0].payloadHash !== hash(raw))
          throw new ConflictException("Billing event bytes changed");
        return { received: true, replayed: true };
      }
      let event: { type: string; data: Record<string, unknown> };
      try {
        event = z
          .object({
            type: z.string().max(100),
            data: z.record(z.string(), z.unknown()),
          })
          .parse(JSON.parse(raw.toString("utf8")));
      } catch {
        throw new BadRequestException("Invalid Polar event");
      }
      const reference = event.type.startsWith("subscription.")
        ? event.data.id
        : event.type.startsWith("order.")
          ? event.data.subscription_id
          : undefined;
      if (!z.uuid().safeParse(reference).success) {
        await this.prisma.billingWebhookReceipt.createMany({
          data: [
            {
              id: randomUUID(),
              provider,
              eventRef: eventId,
              payloadHash: hash(raw),
              status: "ignored",
            },
          ],
        });
        return { received: true, ignored: true };
      }
      const fresh = await this.polar.snapshot(z.uuid().parse(reference));
      const owners = await this.prisma.$transaction((tx) =>
        tx.$queryRaw<{ workspaceId: string; userId: string }[]>(
          Prisma.sql`SELECT * FROM buildkit_private.billing_workspace_context(${fresh.workspaceId}::uuid)`,
        ),
      );
      if (!owners[0]) {
        await this.prisma.billingWebhookReceipt.createMany({
          data: [
            {
              id: randomUUID(),
              provider,
              eventRef: eventId,
              payloadHash: hash(raw),
              status: "ignored",
            },
          ],
        });
        return { received: true, ignored: true };
      }
      return this.applyEvent(
        provider,
        raw,
        { id: eventId, reference: fresh.state.reference },
        owners[0],
        fresh.state,
      );
    }
    if (provider !== "local")
      throw new BadRequestException("Unknown billing provider");
    requireLocalBilling();
    verifyBilling(raw, signature);
    let event: z.infer<typeof BillingEvent>;
    try {
      event = BillingEvent.parse(JSON.parse(raw.toString("utf8")));
    } catch {
      throw new BadRequestException("Invalid billing event");
    }
    return this.applyEvent(provider, raw, event);
  }
  private async hostedDestination(tenant: TenantContext, id: string) {
    const operation = await this.prisma.billingOperation.findFirst({
      where: { id, workspaceId: tenant.workspaceId },
    });
    if (!operation) throw new NotFoundException("Billing operation not found");
    const input = z
      .object({
        ...BillingInput.shape,
        expectedRevision: z.number(),
        providerCheckoutId: z.uuid().optional(),
      })
      .parse(operation.payload);
    const current = await this.ensure(tenant);
    if (input.providerCheckoutId)
      return this.polar.existingCheckout(input.providerCheckoutId);
    if (operation.status === "uncertain" || operation.status === "preparing")
      throw new ConflictException(
        "Checkout creation is awaiting reconciliation. Do not submit another payment.",
      );
    if (
      (input.action !== "checkout" && input.action !== "downgrade") ||
      current.planId !== "free"
    ) {
      if (!current.customerRef)
        throw new ConflictException(
          "Complete a checkout before managing payment details",
        );
      return this.polar.portal(current.customerRef, tenant.workspaceId);
    }
    const claimed = await this.prisma.$transaction(async (tx) => {
      await tx.workspace.updateMany({
        where: { id: tenant.workspaceId },
        data: { updatedAt: new Date() },
      });
      const pending = await tx.billingOperation.findFirst({
        where: {
          workspaceId: tenant.workspaceId,
          id: { not: id },
          status: { in: ["preparing", "ready", "uncertain"] },
        },
      });
      if (pending)
        throw new ConflictException(
          "A hosted checkout is already pending. Complete or resolve that checkout before starting another payment.",
        );
      return tx.billingOperation.updateMany({
        where: { id, status: "created" },
        data: { status: "preparing" },
      });
    });
    if (!claimed.count)
      throw new ConflictException("Billing session is already being prepared");
    try {
      const selected = await this.prisma.billingPlan.findUnique({
        where: { id: input.planId ?? "free" },
      });
      if (!selected) throw new BadRequestException("Unknown plan");
      const response = await this.polar.checkout(
        tenant.workspaceId,
        input.planId ?? "free",
        input.interval,
        id,
        {
          amount:
            input.interval === "yearly" ? selected.yearly : selected.monthly,
          currency: selected.currency,
        },
      );
      await this.prisma.billingOperation.update({
        where: { id },
        data: {
          status: "ready",
          payload: { ...input, providerCheckoutId: response.reference },
        },
      });
      return { url: response.url };
    } catch (error) {
      await this.prisma.billingOperation.updateMany({
        where: { id, status: "preparing" },
        data: { status: "uncertain" },
      });
      throw error;
    }
  }
  private async applyEvent(
    provider: string,
    raw: Buffer,
    event: { id: string; reference: string },
    suppliedTarget?: { workspaceId: string; userId: string },
    suppliedSnapshot?: SubscriptionSnapshot,
  ) {
    const digest = hash(raw);
    const mapping = suppliedTarget
      ? [suppliedTarget]
      : await this.prisma.$transaction((tx) =>
          tx.$queryRaw<{ workspaceId: string; userId: string }[]>(
            Prisma.sql`SELECT * FROM buildkit_private.billing_context(${provider},${event.reference})`,
          ),
        );
    const target = mapping[0];
    const duplicate = await this.prisma.$transaction((tx) =>
      tx.$queryRaw<{ payloadHash: string; status: string }[]>(
        Prisma.sql`SELECT * FROM buildkit_private.billing_receipt(${provider},${event.id})`,
      ),
    );
    if (duplicate[0]) {
      if (duplicate[0].payloadHash !== digest)
        throw new ConflictException(
          "Billing event ID was reused with different bytes",
        );
      return { received: true, replayed: true };
    }
    if (!target) {
      await this.prisma.billingWebhookReceipt.createMany({
        data: [
          {
            id: randomUUID(),
            provider,
            eventRef: event.id,
            payloadHash: digest,
            status: "ignored",
          },
        ],
      });
      return { received: true, ignored: true };
    }
    return databaseIdentity.run(
      {
        ...emptyIdentity(),
        userId: target.userId,
        workspaceId: target.workspaceId,
      },
      () =>
        this.prisma.$transaction(async (tx) => {
          await tx.workspace.updateMany({
            where: { id: target.workspaceId },
            data: { updatedAt: new Date() },
          });
          const exists = await tx.billingWebhookReceipt.findUnique({
            where: { provider_eventRef: { provider, eventRef: event.id } },
          });
          if (exists) {
            if (exists.payloadHash !== digest)
              throw new ConflictException("Billing event conflict");
            return { received: true, replayed: true };
          }
          // Local provider state is authoritative; event bodies never grant a plan.
          const local = suppliedSnapshot
            ? null
            : await tx.localBillingState.findUnique({
                where: { workspaceId: target.workspaceId },
              });
          if (!suppliedSnapshot && !local)
            throw new ConflictException("Provider snapshot unavailable");
          const snapshot = Snapshot.parse(suppliedSnapshot ?? local?.snapshot);
          if (snapshot.reference !== event.reference)
            throw new ConflictException("Provider reference mismatch");
          const current = await tx.billingSubscription.findUniqueOrThrow({
            where: { workspaceId: target.workspaceId },
          });
          const fresh = snapshot.version > current.providerVersion;
          if (fresh) {
            await tx.billingSubscription.update({
              where: { workspaceId: target.workspaceId },
              data: {
                customerRef: snapshot.customerRef,
                subscriptionRef: snapshot.reference,
                planId: snapshot.planId,
                interval: snapshot.interval,
                status: snapshot.status,
                currentPeriodStart: new Date(snapshot.periodStart),
                currentPeriodEnd: new Date(snapshot.periodEnd),
                cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
                pendingPlanId: snapshot.pendingPlanId,
                graceEndsAt: snapshot.graceEndsAt
                  ? new Date(snapshot.graceEndsAt)
                  : null,
                providerVersion: snapshot.version,
                revision: { increment: 1 },
              },
            });
            const active =
              snapshot.status === "active" ||
              (snapshot.status === "past_due" &&
                snapshot.graceEndsAt &&
                new Date(snapshot.graceEndsAt) > new Date());
            await tx.workspace.update({
              where: { id: target.workspaceId },
              data: { planTier: active ? snapshot.planId : "free" },
            });
            if (provider === "polar")
              await tx.billingOperation.updateMany({
                where: { workspaceId: target.workspaceId, status: "ready" },
                data: { status: "completed" },
              });
            await tx.workspaceEvent.create({
              data: {
                id: randomUUID(),
                workspaceId: target.workspaceId,
                action: "billing.subscription_updated",
                entityType: "billing",
                entityId: current.id,
                summary: "Verified billing provider state applied",
                metadata: {
                  planId: snapshot.planId,
                  status: snapshot.status,
                  version: snapshot.version,
                },
              },
            });
          }
          await tx.billingWebhookReceipt.create({
            data: {
              id: randomUUID(),
              workspaceId: target.workspaceId,
              provider,
              eventRef: event.id,
              payloadHash: digest,
              status: fresh ? "processed" : "stale",
            },
          });
          return { received: true, stale: !fresh };
        }),
    );
  }
}
