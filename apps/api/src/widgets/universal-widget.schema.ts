import { validManual } from "../runtime/manual";
import { evaluateWithAddons } from "../runtime/evaluate-with-addons";
import { z } from "zod";
import { RulesEngineError } from "../rules/expression";
import {
  evaluateWidgetRules,
  type RulesEvaluationResult,
  type RulesWidgetConfig,
} from "../rules/rules-engine";

export const WidgetFieldOptionSchema = z
  .object({
    value: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    description: z.string().trim().max(250).optional(),
    priceDelta: z.number().finite().optional(),
  })
  .strict();

export const WidgetFieldSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(160),
    type: z.enum([
      "number",
      "range",
      "select",
      "radio",
      "boolean",
      "text",
      "multi_select",
    ]),
    required: z.boolean().default(false),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().optional(),
    calendar: z.literal(true).optional(),
    rate: z.number().min(0).max(1e8).multipleOf(0.01).optional(),
    chargeBy: z.string().max(64).optional(),
    unit: z.string().trim().max(32).optional(),
    defaultValue: z
      .union([z.string(), z.number(), z.boolean(), z.array(z.string())])
      .optional(),
    visibleWhen: z.string().trim().max(500).optional(),
    options: z.array(WidgetFieldOptionSchema).max(50).optional(),
  })
  .strict();

export const WidgetSectionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(300).optional(),
    fieldIds: z.array(z.string().trim().min(1).max(64)).max(50),
    visibleWhen: z.string().trim().max(500).optional(),
  })
  .strict();

export const PricingTierSchema = z
  .object({
    upTo: z.number().positive().nullable(),
    unitRate: z.number().nonnegative(),
  })
  .strict();

export const WidgetPricingSchema = z
  .object({
    mode: z
      .enum(["per_unit", "tiered", "package", "formula"])
      .default("per_unit"),
    tierMode: z.enum(["flat", "progressive"]).default("flat"),
    roundingMode: z
      .enum(["half_up", "half_even", "ceil", "floor"])
      .default("half_up"),
    decimals: z.number().int().min(0).max(6).default(2),
    unitFieldId: z.string().trim().min(1).max(64).optional(),
    unitRate: z.number().nonnegative().default(0),
    baseFee: z.number().nonnegative().default(0),
    rangeSpreadPercent: z.number().min(0).max(50).default(0),
    tiers: z.array(PricingTierSchema).max(20).optional(),
    formula: z.string().trim().max(500).optional(),
  })
  .strict();

export const WidgetResultsSchema = z
  .object({
    kind: z.enum(["recommendation", "eligibility"]).optional(),
    headline: z.string().trim().min(1).max(160).default("Estimated quote"),
    showBreakdown: z.boolean().default(true),
    showRange: z.boolean().default(false),
    ctaLabel: z.string().trim().min(1).max(80).default("Get my exact quote"),
  })
  .strict();

export const WidgetBrandingSchema = z
  .object({
    primaryColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#111827"),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#2563EB"),
    logoUrl: z.string().url().max(500).nullable().optional(),
    showPoweredBy: z.boolean().default(true),
  })
  .strict();

export const WidgetLeadCaptureSchema = z
  .object({
    enabled: z.boolean().default(true),
    direct: z.boolean().optional(),
    channel: z.enum(["inbox", "whatsapp", "both"]).default("inbox"),
    whatsappNumber: z.string().trim().min(6).max(24).nullable().optional(),
    requireConsent: z.boolean().default(true),
    consentText: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .default("I agree to be contacted regarding this estimate."),
  })
  .strict();

export const DerivedVariableSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    formula: z.string().trim().min(1).max(500),
  })
  .strict();

export const LookupRowSchema = z
  .object({
    match: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    value: z.number().finite(),
  })
  .strict();

export const LookupTableSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    keyFieldId: z.string().trim().min(1).max(64),
    mode: z.enum(["exact", "range"]),
    rows: z.array(LookupRowSchema).max(100),
    defaultValue: z.number().finite().optional(),
  })
  .strict();

export const ValidationRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    fieldId: z.string().trim().min(1).max(64).optional(),
    condition: z.string().trim().min(1).max(500),
    message: z.string().trim().min(1).max(200),
  })
  .strict();

export const DecisionRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    condition: z.string().trim().min(1).max(500),
    outcomeType: z.enum(["recommend", "eligible", "ineligible", "addon"]),
    label: z.string().trim().min(1).max(160),
    explanation: z.string().trim().min(1).max(400),
    priceDelta: z.number().finite().optional(),
  })
  .strict();

const answer = z
  .object({
    label: z.string().trim().min(1).max(160),
    explanation: z.string().trim().min(1).max(400),
  })
  .strict();
const configSchema = z
  .object({
    manual: z
      .object({
        feeLabel: z.string().trim().min(1).max(80),
        decision: z
          .object({
            field: z.string().max(64),
            minimum: z.number().positive().max(1e6),
            tiers: z
              .array(
                answer.extend({
                  minimum: z.number().positive().max(1e6),
                  eligible: z.boolean(),
                }),
              )
              .max(8)
              .optional(),
            above: answer,
            below: answer,
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    wedding: z.literal(true).optional(),
    schemaVersion: z.literal("1.0").default("1.0"),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .default("USD"),
    locale: z.enum(["en", "ur", "es", "nl", "ar"]).default("en"),
    sections: z.array(WidgetSectionSchema).max(20).default([]),
    fields: z.array(WidgetFieldSchema).max(100).default([]),
    pricing: WidgetPricingSchema.default({
      mode: "per_unit",
      tierMode: "flat",
      roundingMode: "half_up",
      decimals: 2,
      unitRate: 0,
      baseFee: 0,
      rangeSpreadPercent: 0,
    }),
    results: WidgetResultsSchema.default({
      headline: "Estimated quote",
      showBreakdown: true,
      showRange: false,
      ctaLabel: "Get my exact quote",
    }),
    branding: WidgetBrandingSchema.default({
      primaryColor: "#111827",
      accentColor: "#2563EB",
      showPoweredBy: true,
    }),
    leadCapture: WidgetLeadCaptureSchema.default({
      enabled: true,
      channel: "inbox",
      requireConsent: true,
      consentText: "I agree to be contacted regarding this estimate.",
    }),
    derivedVariables: z.array(DerivedVariableSchema).max(30).optional(),
    lookupTables: z.array(LookupTableSchema).max(20).optional(),
    validationRules: z.array(ValidationRuleSchema).max(50).optional(),
    decisionRules: z.array(DecisionRuleSchema).max(50).optional(),
  })
  .strict();

export type UniversalWidgetConfig = z.infer<typeof configSchema>;
export const UniversalWidgetConfigSchema = configSchema.refine(
  validManual,
  "Review your questions, rates and result settings.",
);

export function getUniversalWidgetJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(UniversalWidgetConfigSchema) as Record<string, unknown>;
}

export type SampleSimulationResult = RulesEvaluationResult;

export function customerConfig(raw: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([key]) => !["onboardingAnswers", "whatsappNumber"].includes(key),
    ),
  );
}

export function evaluateSampleWidget(
  rawConfig: Record<string, unknown>,
  inputs: Record<string, unknown>,
  acceptedAddonIds: string[] = [],
): SampleSimulationResult {
  const candidate = customerConfig(rawConfig);
  const parsed = UniversalWidgetConfigSchema.safeParse(candidate);
  if (!parsed.success)
    throw new RulesEngineError(
      "TYPE_MISMATCH",
      "Saved widget configuration needs review before simulation",
    );
  const config: UniversalWidgetConfig = parsed.data;

  if (
    config.manual ||
    config.wedding ||
    config.results?.kind ||
    config.decisionRules?.some((rule) => rule.outcomeType === "addon")
  )
    return evaluateWithAddons({
      config,
      inputs,
      acceptedAddonIds,
      declinedAddonIds: [],
    });
  return evaluateWidgetRules(config as unknown as RulesWidgetConfig, inputs);
}
