import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { findSystemTemplate } from "../discovery/template-catalogue";
import { UniversalWidgetConfigSchema } from "../widgets/universal-widget.schema";
export const FactKey = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9_]{0,63}$/)
  .refine(
    (value) =>
      ![
        "facts",
        "constructor",
        "prototype",
        "studio",
        "onboardingAnswers",
      ].includes(value),
    "Choose a different fact key",
  );
export const FactValue = z.union([
  z.string().max(1000),
  z.number().finite().min(-1e12).max(1e12),
  z.boolean(),
]);
export const FactInput = z.object({
  key: FactKey,
  value: FactValue,
  confirmed: z.boolean().default(false),
});
export const FactInputs = z
  .array(FactInput)
  .max(100)
  .refine(
    (items) => new Set(items.map((item) => item.key)).size === items.length,
    "Fact keys must be unique",
  );
const StoredFact = FactInput.extend({
  source: z.literal("manual"),
  version: z.number().int().positive(),
  actorUserId: z.uuid(),
  updatedAt: z.iso.datetime(),
});
export type BusinessFact = z.infer<typeof StoredFact>;
export const Targets = z.enum([
  "currency",
  "locale",
  "pricing.unitRate",
  "pricing.baseFee",
  "pricing.rangeSpreadPercent",
  "branding.primaryColor",
  "branding.accentColor",
  "branding.logoUrl",
  "leadCapture.whatsappNumber",
  "leadCapture.consentText",
  "results.headline",
]);
export type FactTarget = z.infer<typeof Targets>;
export const BindingInput = z
  .object({
    bindings: z.partialRecord(Targets, FactKey),
    overrides: z.partialRecord(Targets, FactValue.nullable()).default({}),
  })
  .strict();
const Metadata = BindingInput.extend({
  appliedVersions: z
    .record(z.string(), z.number().int().nonnegative())
    .default({}),
});
export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
export function factsOf(profile: unknown): BusinessFact[] {
  const facts = record(profile).facts;
  if (facts === undefined) return [];
  const parsed = z.array(StoredFact).max(100).safeParse(facts);
  if (!parsed.success)
    throw new BadRequestException(
      "Saved business facts need review before they can be reused",
    );
  return parsed.data;
}
export function normalizeProfile(
  next: Record<string, unknown>,
  previous: unknown,
  actorUserId: string,
) {
  const old = factsOf(previous),
    oldMap = new Map(old.map((fact) => [fact.key, fact]));
  if (next.facts === undefined)
    return { ...next, ...(old.length ? { facts: old } : {}) };
  const parsed = FactInputs.safeParse(next.facts);
  if (!parsed.success)
    throw new BadRequestException(
      "Review fact keys, types and confirmation states",
    );
  const facts = parsed.data.map((input) => {
    const prior = oldMap.get(input.key);
    if (
      prior &&
      JSON.stringify(prior.value) === JSON.stringify(input.value) &&
      prior.confirmed === input.confirmed
    )
      return prior;
    return {
      ...input,
      source: "manual" as const,
      version: (prior?.version ?? 0) + 1,
      actorUserId,
      updatedAt: new Date().toISOString(),
    };
  });
  const result = { ...next };
  for (const fact of [...old, ...facts]) delete result[fact.key];
  return { ...result, facts };
}
export function effectiveProfile(profile: unknown) {
  const result = { ...record(profile) };
  for (const fact of factsOf(profile)) {
    delete result[fact.key];
    if (fact.confirmed) result[fact.key] = fact.value;
  }
  return result;
}
export function metadataOf(value: unknown) {
  const parsed = Metadata.safeParse(value ?? {});
  if (parsed.success) return parsed.data;
  const input = record(value);
  if (!Object.keys(input).length)
    return { bindings: {}, overrides: {}, appliedVersions: {} };
  throw new BadRequestException("Saved profile bindings need review");
}
export function getTarget(config: unknown, target: FactTarget): unknown {
  const [parent, child] = target.split(".");
  if (!parent) return undefined;
  return child ? record(record(config)[parent])[child] : record(config)[parent];
}
function putTarget(
  config: Record<string, unknown>,
  target: FactTarget,
  value: unknown,
) {
  const [parent, child] = target.split(".");
  if (!parent) return;
  if (child) {
    const next = { ...record(config[parent]) };
    if (value === undefined) delete next[child];
    else next[child] = value;
    config[parent] = next;
  } else if (value === undefined) delete config[parent];
  else config[parent] = value;
}
export function resolveBusinessFacts(
  config: Record<string, unknown>,
  templateId: string,
  profile: unknown,
  rawMetadata: unknown,
) {
  const metadata = metadataOf(rawMetadata),
    facts = new Map(factsOf(profile).map((fact) => [fact.key, fact])),
    template = findSystemTemplate(templateId);
  const defaults = UniversalWidgetConfigSchema.parse(
    template
      ? { ...template.defaultConfig, currency: template.defaultCurrency }
      : {},
  );
  const next = structuredClone(config),
    appliedVersions: Record<string, number> = {},
    diff: {
      target: FactTarget;
      before: unknown;
      after: unknown;
      source: string;
      factKey: string;
    }[] = [];
  for (const [rawTarget, key] of Object.entries(metadata.bindings)) {
    const target = Targets.parse(rawTarget);
    if (!key) continue;
    const fact = facts.get(key),
      overridden = Object.hasOwn(metadata.overrides, target);
    const value = overridden
      ? metadata.overrides[target]
      : fact?.confirmed
        ? fact.value
        : getTarget(defaults, target);
    putTarget(next, target, value);
    appliedVersions[key] = fact?.confirmed ? fact.version : 0;
    if (JSON.stringify(getTarget(config, target)) !== JSON.stringify(value))
      diff.push({
        target,
        before: getTarget(config, target) ?? null,
        after: value ?? null,
        source: overridden
          ? "widget override"
          : fact?.confirmed
            ? "confirmed business fact"
            : "template default",
        factKey: key,
      });
  }
  const parsed = UniversalWidgetConfigSchema.safeParse(next);
  if (!parsed.success)
    throw new BadRequestException(
      "A fact does not match its linked widget field. Review its type and value.",
    );
  return {
    config: parsed.data,
    metadata: { ...metadata, appliedVersions },
    diff,
  };
}
export function preserveManualOverrides(
  previousConfig: unknown,
  nextConfig: unknown,
  rawMetadata: unknown,
) {
  const metadata = metadataOf(rawMetadata);
  for (const rawTarget of Object.keys(metadata.bindings)) {
    const target = Targets.parse(rawTarget);
    if (
      JSON.stringify(getTarget(previousConfig, target)) !==
      JSON.stringify(getTarget(nextConfig, target))
    ) {
      const value = getTarget(nextConfig, target);
      const parsed = FactValue.nullable().safeParse(value);
      if (parsed.success) metadata.overrides[target] = parsed.data;
      else delete metadata.overrides[target];
    }
  }
  return metadata;
}
