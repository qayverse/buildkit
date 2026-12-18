import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
  ForbiddenException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  Snapshot,
  Tier,
  Interval,
  type SubscriptionSnapshot,
} from "./contracts";
import { localBilling } from "./signature";
export function billingMode(): "local" | "polar" | "unconfigured" {
  if (localBilling()) return "local";
  return process.env.BILLING_PROVIDER === "polar" &&
    process.env.POLAR_ACCESS_TOKEN
    ? "polar"
    : "unconfigured";
}
export function productMap() {
  try {
    const data = z
      .record(z.string(), z.uuid())
      .parse(JSON.parse(process.env.POLAR_PRODUCT_IDS ?? "{}"));
    for (const key of Object.keys(data)) {
      if (!/^(creator|business|agency|white_label)_(monthly|yearly)$/.test(key))
        throw Error();
    }
    if (new Set(Object.values(data)).size !== Object.keys(data).length)
      throw Error();
    return data;
  } catch {
    throw new ServiceUnavailableException(
      "Configure unique Polar product IDs for each plan and interval",
    );
  }
}
export function portalUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    (url.hostname !== "polar.sh" && !url.hostname.endsWith(".polar.sh"))
  )
    throw new ServiceUnavailableException("Invalid Polar destination");
  return url.href;
}
export function verifyPolar(raw: Buffer, headers: Record<string, string>) {
  const id = headers["webhook-id"] ?? "",
    timestamp = headers["webhook-timestamp"] ?? "",
    signatures = headers["webhook-signature"] ?? "";
  if (
    !/^[A-Za-z0-9_-]{1,200}$/.test(id) ||
    !/^\d{10}$/.test(timestamp) ||
    signatures.length > 512 ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
  )
    throw new ForbiddenException("Invalid Polar signature");
  const secrets = [
    process.env.POLAR_WEBHOOK_SECRET,
    process.env.POLAR_WEBHOOK_SECRET_PREVIOUS,
  ].filter((value): value is string => !!value);
  if (!secrets.length)
    throw new ServiceUnavailableException("Configure Polar webhook signing");
  const candidates = signatures
    .split(/\s+/)
    .filter((item) => item.startsWith("v1,"))
    .slice(0, 5)
    .map((item) => Buffer.from(item.slice(3), "base64"));
  const valid = secrets.some((secret) =>
    [
      Buffer.from(secret, "utf8"),
      ...(secret.startsWith("whsec_")
        ? [Buffer.from(secret.slice(6), "base64")]
        : []),
    ].some((key) => {
      const expected = createHmac("sha256", key)
        .update(id + "." + timestamp + ".")
        .update(raw)
        .digest();
      return candidates.some(
        (value) =>
          value.length === expected.length && timingSafeEqual(value, expected),
      );
    }),
  );
  if (!valid) throw new ForbiddenException("Invalid Polar signature");
  return id;
}
@Injectable()
export class PolarAdapter {
  constructor(
    @Optional()
    @Inject("POLAR_HTTP")
    private readonly http: typeof fetch = fetch,
  ) {}
  async request(path: string, method = "GET", body?: object) {
    const token = process.env.POLAR_ACCESS_TOKEN;
    if (!token)
      throw new ServiceUnavailableException(
        "Polar access token is not configured",
      );
    const environment =
      process.env.POLAR_ENVIRONMENT ??
      (process.env.NODE_ENV === "production" ? "production" : "sandbox");
    if (!["sandbox", "production"].includes(environment))
      throw new ServiceUnavailableException("Invalid Polar environment");
    const origin =
      environment === "sandbox"
        ? "https://sandbox-api.polar.sh"
        : "https://api.polar.sh";
    try {
      const response = await this.http(origin + "/v1" + path, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Polar-Version": "2026-10",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw Error("POLAR_UNAVAILABLE");
      }
      if (!response.body) throw Error("EMPTY_POLAR_RESPONSE");
      const reader = response.body.getReader();
      let size = 0;
      const chunks: Buffer[] = [];
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.length;
          if (size > 256 * 1024) throw Error("POLAR_RESPONSE_TOO_LARGE");
          chunks.push(Buffer.from(part.value));
        }
      } finally {
        await reader.cancel();
        reader.releaseLock();
      }
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    } catch {
      throw new ServiceUnavailableException(
        "Polar is unavailable. No local payment fallback was applied. Retry after checking billing status.",
      );
    }
  }
  private returnUrl(workspaceId: string) {
    const raw = process.env.STUDIO_ORIGIN;
    if (!raw) throw new ServiceUnavailableException("Configure Studio origin");
    const origin = new URL(raw);
    if (
      origin.origin !== raw ||
      origin.username ||
      origin.password ||
      (origin.protocol !== "https:" &&
        !(
          process.env.NODE_ENV !== "production" &&
          origin.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(origin.hostname)
        ))
    )
      throw new ServiceUnavailableException("Invalid Studio origin");
    return raw + "/billing?workspace=" + workspaceId;
  }
  async checkout(
    workspaceId: string,
    planId: string,
    interval: string,
    operationId: string,
    expected: { amount: number; currency: string },
  ) {
    const product = productMap()[planId + "_" + interval];
    if (!product)
      throw new ServiceUnavailableException(
        "Configure the Polar product for this plan and interval",
      );
    const productDetails = z
      .object({
        id: z.uuid(),
        is_archived: z.boolean(),
        recurring_interval: z.string(),
        prices: z
          .array(
            z.object({
              amount_type: z.string(),
              price_amount: z.number().int().nonnegative().optional(),
              price_currency: z.string(),
              is_archived: z.boolean(),
            }),
          )
          .max(100),
      })
      .safeParse(await this.request("/products/" + product));
    if (
      !productDetails.success ||
      productDetails.data.id !== product ||
      productDetails.data.is_archived ||
      productDetails.data.recurring_interval !==
        (interval === "yearly" ? "year" : "month") ||
      !productDetails.data.prices.some(
        (price) =>
          !price.is_archived &&
          price.amount_type === "fixed" &&
          price.price_amount === expected.amount &&
          price.price_currency.toUpperCase() === expected.currency,
      )
    )
      throw new ServiceUnavailableException(
        "Polar pricing differs from the configured catalogue. Reconcile the product price, currency and interval before checkout.",
      );
    const data = z.object({ id: z.uuid(), url: z.url() }).parse(
      await this.request("/checkouts/", "POST", {
        products: [product],
        external_customer_id: workspaceId,
        success_url: this.returnUrl(workspaceId),
        return_url: this.returnUrl(workspaceId),
        metadata: { workspace_id: workspaceId, operation_id: operationId },
        allow_trial: false,
      }),
    );
    return { reference: data.id, url: portalUrl(data.url) };
  }
  async existingCheckout(reference: string) {
    z.uuid().parse(reference);
    const data = z
      .object({ url: z.url() })
      .parse(await this.request("/checkouts/" + reference));
    return { url: portalUrl(data.url) };
  }
  async portal(customerRef: string, workspaceId: string) {
    const data = z.object({ customer_portal_url: z.url() }).parse(
      await this.request("/customer-sessions/", "POST", {
        customer_id: customerRef,
        return_url: this.returnUrl(workspaceId),
      }),
    );
    return { url: portalUrl(data.customer_portal_url) };
  }
  async snapshot(
    reference: string,
  ): Promise<{ workspaceId: string; state: SubscriptionSnapshot }> {
    z.uuid().parse(reference);
    const data = z
      .object({
        id: z.uuid(),
        customer_id: z.uuid(),
        product_id: z.uuid(),
        status: z.string(),
        current_period_start: z.iso.datetime(),
        current_period_end: z.iso.datetime(),
        created_at: z.iso.datetime(),
        modified_at: z.iso.datetime().nullable(),
        cancel_at_period_end: z.boolean(),
        ended_at: z.iso.datetime().nullable().optional(),
        past_due_at: z.iso.datetime().nullable().optional(),
        customer: z.object({ external_id: z.uuid() }),
        pending_update: z
          .object({ product_id: z.uuid() })
          .nullable()
          .optional(),
      })
      .parse(await this.request("/subscriptions/" + reference));
    const map = productMap(),
      entry = Object.entries(map).find(([, id]) => id === data.product_id);
    if (!entry)
      throw new ServiceUnavailableException(
        "Polar product does not map to an approved plan",
      );
    const match =
      /^(creator|business|agency|white_label)_(monthly|yearly)$/.exec(entry[0]);
    if (!match) throw new BadRequestException("Invalid plan mapping");
    const stamp = data.modified_at ?? data.created_at;
    const micro = Number(
      (/\.(\d+)/.exec(stamp)?.[1] ?? "").padEnd(6, "0").slice(3, 6),
    );
    const version = Date.parse(stamp) * 1000 + micro;
    const pending = data.pending_update
      ? Object.entries(map).find(
          ([, id]) => id === data.pending_update?.product_id,
        )?.[0]
      : null;
    const status =
      data.status === "past_due"
        ? "past_due"
        : ["active", "trialing"].includes(data.status) ||
            (data.status === "canceled" &&
              data.cancel_at_period_end &&
              !data.ended_at)
          ? "active"
          : data.status === "canceled"
            ? "canceled"
            : "unpaid";
    const graceDays = z.coerce
      .number()
      .int()
      .min(0)
      .max(14)
      .parse(process.env.BILLING_GRACE_DAYS ?? "3");
    return {
      workspaceId: data.customer.external_id,
      state: Snapshot.parse({
        reference: data.id,
        customerRef: data.customer_id,
        planId: Tier.parse(match[1]),
        interval: Interval.parse(match[2]),
        status,
        periodStart: data.current_period_start,
        periodEnd: data.current_period_end,
        cancelAtPeriodEnd: data.cancel_at_period_end,
        pendingPlanId: pending
          ? Tier.parse(pending.replace(/_(monthly|yearly)$/, ""))
          : null,
        graceEndsAt:
          status === "past_due" && data.past_due_at
            ? new Date(
                Date.parse(data.past_due_at) + graceDays * 86400000,
              ).toISOString()
            : null,
        version,
      }),
    };
  }
}
