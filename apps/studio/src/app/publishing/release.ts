import { valid, type Tool } from "../model";
import { validDocument, initialDocument } from "../builder/document";
import { validate } from "../rules/engine";
export type Snapshot = Pick<
  Tool,
  "name" | "template" | "rate" | "fee" | "currency" | "builder" | "rules"
>;
export type Settings = {
  slug: string;
  title: string;
  origins: string;
  indexable: boolean;
};
export type Release = {
  id: string;
  at: string;
  checksum: string;
  snapshot: Snapshot;
  settings: Settings;
  reviewer: string;
};
export type Publication = { settings: Settings; releases: Release[] };
export function snapshot(t: Tool): Snapshot {
  return {
    name: t.name,
    template: t.template,
    rate: t.rate,
    fee: t.fee,
    currency: t.currency ?? "USD",
    builder: t.builder,
    rules: t.rules,
  };
}
export function check(t: Tool, s: Settings): string[] {
  const problems: string[] = [];
  if (t.archived) problems.push("Restore this tool before publishing.");
  if (!valid(t)) problems.push("Complete the tool name and pricing.");
  if (t.builder && !validDocument(t.builder))
    problems.push("Review the form configuration.");
  if (t.rules) {
    const error = validate(t.rules, t.builder ?? initialDocument(t.name));
    if (error) problems.push(error);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) || s.slug.length > 64)
    problems.push(
      "Use a URL slug of up to 64 lowercase letters, numbers and hyphens.",
    );
  if (!s.title.trim() || s.title.length > 80)
    problems.push("Enter a public title of up to 80 characters.");
  const origins = s.origins
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
  if (
    origins.length > 20 ||
    origins.some((v) => {
      try {
        const url = new URL(v);
        return url.protocol !== "https:" || url.origin !== v;
      } catch {
        return true;
      }
    })
  )
    problems.push("Enter up to 20 HTTPS origins, one per line, without paths.");
  return problems;
}
export async function checksum(value: Snapshot, settings: Settings) {
  const bytes = new TextEncoder().encode(
    JSON.stringify({ snapshot: value, settings }),
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function differences(a: Snapshot, b: Snapshot) {
  return (
    ["name", "template", "rate", "fee", "currency", "builder", "rules"] as const
  ).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
}
