import { z } from "zod";
export const Tier = z.enum([
  "free",
  "creator",
  "business",
  "agency",
  "white_label",
]);
export const Interval = z.enum(["monthly", "yearly"]);
export const Limits = z
  .object({
    widgets: z.number().int().positive().max(100000).nullable(),
    published: z.number().int().positive().max(100000).nullable(),
    aiCredits: z.number().int().positive().max(1000000).nullable(),
    leads: z.number().int().positive().max(10000000).nullable(),
    seats: z.number().int().positive().max(50),
    brandingRemoval: z.boolean(),
  })
  .strict();
export type Entitlements = z.infer<typeof Limits>;
export const Plan = z
  .object({
    id: Tier,
    name: z.string().min(1).max(50),
    description: z.string().max(300),
    currency: z.string().regex(/^[A-Z]{3}$/),
    monthly: z.number().int().nonnegative().max(100000000),
    yearly: z.number().int().nonnegative().max(100000000),
    features: z.array(z.string().max(200)).max(20),
    limits: Limits,
  })
  .strict();
export const Catalogue = z
  .array(Plan)
  .length(5)
  .refine(
    (items) => new Set(items.map((p) => p.id)).size === 5,
    "Configure each approved tier exactly once",
  );
export const Action = z.enum([
  "checkout",
  "downgrade",
  "cancel",
  "resume",
  "payment-method",
  "payment-recovery",
]);
export const BillingInput = z
  .object({
    action: Action,
    planId: Tier.optional(),
    interval: Interval.default("monthly"),
    returnPath: z.string().max(200).optional(),
  })
  .strict();
export const Snapshot = z
  .object({
    reference: z.string().min(1).max(128),
    customerRef: z.string().min(1).max(128),
    planId: Tier,
    interval: Interval,
    status: z.enum(["active", "past_due", "unpaid", "canceled"]),
    periodStart: z.iso.datetime(),
    periodEnd: z.iso.datetime(),
    cancelAtPeriodEnd: z.boolean(),
    pendingPlanId: Tier.nullable(),
    graceEndsAt: z.iso.datetime().nullable(),
    version: z.number().int().positive(),
  })
  .strict();
export type SubscriptionSnapshot = z.infer<typeof Snapshot>;
export const BillingEvent = z
  .object({
    id: z.uuid(),
    type: z.enum(["subscription.updated", "invoice.paid", "invoice.failed"]),
    reference: z.string().min(1).max(128),
    created: z.number().int().positive(),
  })
  .strict();
export function monthlyWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
  return { start, end };
}
