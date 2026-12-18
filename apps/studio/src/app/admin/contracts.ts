export type AdminRecord = {
  id: string;
  name: string;
  status: "active" | "suspended" | "degraded" | "inactive";
  detail: string;
  updatedAt: string;
  revision: string;
};
export type AuditEntry = {
  id: string;
  actor: string;
  action: string;
  scope: string;
  at: string;
};
export type AdminData = {
  role?: "support" | "operator";
  scopeReason?: string;
  expiresAt?: string;
  authorized: true;
  mfa: true;
  scope: string;
  revision: string;
  users: AdminRecord[];
  workspaces: AdminRecord[];
  subscriptions: AdminRecord[];
  templates: AdminRecord[];
  services: AdminRecord[];
  audit: AuditEntry[];
  metrics: { label: string; value: number; unit: string }[];
};
export function validAdmin(value: unknown): value is AdminData {
  if (!value || typeof value !== "object") return false;
  const data = value as AdminData;
  const records = (items: unknown): boolean =>
    Array.isArray(items) &&
    items.length <= 200 &&
    items.every(
      (record) =>
        record &&
        typeof record.id === "string" &&
        typeof record.name === "string" &&
        ["active", "suspended", "degraded", "inactive"].includes(
          record.status,
        ) &&
        typeof record.detail === "string" &&
        typeof record.revision === "string" &&
        Number.isFinite(Date.parse(record.updatedAt)),
    );
  return (
    data.authorized === true &&
    data.mfa === true &&
    typeof data.scope === "string" &&
    !!data.scope.trim() &&
    typeof data.revision === "string" &&
    [
      data.users,
      data.workspaces,
      data.subscriptions,
      data.templates,
      data.services,
    ].every(records) &&
    Array.isArray(data.audit) &&
    data.audit.length <= 500 &&
    data.audit.every(
      (entry) =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.actor === "string" &&
        typeof entry.action === "string" &&
        typeof entry.scope === "string" &&
        Number.isFinite(Date.parse(entry.at)),
    ) &&
    Array.isArray(data.metrics) &&
    data.metrics.length <= 30 &&
    data.metrics.every(
      (metric) =>
        metric &&
        typeof metric.label === "string" &&
        Number.isFinite(metric.value) &&
        metric.value >= 0 &&
        typeof metric.unit === "string",
    )
  );
}
