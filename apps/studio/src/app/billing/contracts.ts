export type Plan = {
  id: string;
  name: string;
  description: string;
  currency: string;
  monthly: number;
  yearly: number;
  features: string[];
};
export type Invoice = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  status: "paid" | "open" | "void";
  url?: string;
};
export type Billing = {
  demo?: boolean;
  planId: string;
  status: "active" | "past_due" | "canceling" | "free";
  interval: "monthly" | "yearly";
  periodEnd?: string;
  plans: Plan[];
  usage: { label: string; used: number; limit: number | null }[];
  invoices: Invoice[];
  payment?: { brand: string; last4: string; expiry: string };
  revision: string;
  mode?: "local" | "polar" | "unconfigured";
  pricingNotice?: string;
  subscribedPlanId?: string;
  pendingPlanId?: string | null;
  graceEndsAt?: string;
  usageResetsAt?: string;
};
export function safeUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 2048)
    throw Error("Invalid billing destination.");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Invalid billing destination.");
  return url.href;
}
export function validBilling(value: unknown): value is Billing {
  if (!value || typeof value !== "object") return false;
  const data = value as Billing;
  return (
    typeof data.planId === "string" &&
    typeof data.revision === "string" &&
    ["active", "past_due", "canceling", "free"].includes(data.status) &&
    ["monthly", "yearly"].includes(data.interval) &&
    Array.isArray(data.plans) &&
    data.plans.length <= 20 &&
    data.plans.every(
      (plan) =>
        typeof plan.id === "string" &&
        typeof plan.name === "string" &&
        typeof plan.description === "string" &&
        /^[A-Z]{3}$/.test(plan.currency) &&
        Number.isSafeInteger(plan.monthly) &&
        plan.monthly >= 0 &&
        Number.isSafeInteger(plan.yearly) &&
        plan.yearly >= 0 &&
        Array.isArray(plan.features) &&
        plan.features.every((feature) => typeof feature === "string"),
    ) &&
    Array.isArray(data.usage) &&
    data.usage.every(
      (item) =>
        typeof item.label === "string" &&
        Number.isFinite(item.used) &&
        item.used >= 0 &&
        (item.limit === null ||
          (Number.isFinite(item.limit) && item.limit > 0)),
    ) &&
    Array.isArray(data.invoices) &&
    data.invoices.length <= 100 &&
    data.invoices.every(
      (invoice) =>
        typeof invoice.id === "string" &&
        Number.isFinite(Date.parse(invoice.date)) &&
        Number.isSafeInteger(invoice.amount) &&
        invoice.amount >= 0 &&
        /^[A-Z]{3}$/.test(invoice.currency) &&
        ["paid", "open", "void"].includes(invoice.status),
    ) &&
    (!data.payment ||
      (typeof data.payment.brand === "string" &&
        /^\d{4}$/.test(data.payment.last4) &&
        typeof data.payment.expiry === "string"))
  );
}
export function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(
    amount / 100,
  );
}
