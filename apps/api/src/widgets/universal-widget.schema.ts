import { z } from 'zod';

export const WidgetFieldOptionSchema = z
  .object({
    value: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    priceDelta: z.number().finite().optional(),
  })
  .strict();

export const WidgetFieldSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(160),
    type: z.enum([
      'number',
      'range',
      'select',
      'radio',
      'boolean',
      'text',
      'multi_select',
    ]),
    required: z.boolean().default(false),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().positive().optional(),
    unit: z.string().trim().max(32).optional(),
    defaultValue: z
      .union([z.string(), z.number(), z.boolean(), z.array(z.string())])
      .optional(),
    options: z.array(WidgetFieldOptionSchema).max(50).optional(),
  })
  .strict();

export const WidgetSectionSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(300).optional(),
    fieldIds: z.array(z.string().trim().min(1).max(64)).max(50),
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
      .enum(['per_unit', 'tiered', 'package', 'formula'])
      .default('per_unit'),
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
    headline: z.string().trim().min(1).max(160).default('Estimated quote'),
    showBreakdown: z.boolean().default(true),
    showRange: z.boolean().default(false),
    ctaLabel: z.string().trim().min(1).max(80).default('Get my exact quote'),
  })
  .strict();

export const WidgetBrandingSchema = z
  .object({
    primaryColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#111827'),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#2563EB'),
    logoUrl: z.string().url().max(500).nullable().optional(),
    showPoweredBy: z.boolean().default(true),
  })
  .strict();

export const WidgetLeadCaptureSchema = z
  .object({
    enabled: z.boolean().default(true),
    channel: z.enum(['inbox', 'whatsapp', 'both']).default('inbox'),
    whatsappNumber: z.string().trim().min(6).max(24).nullable().optional(),
    requireConsent: z.boolean().default(true),
    consentText: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .default('I agree to be contacted regarding this estimate.'),
  })
  .strict();

export const UniversalWidgetConfigSchema = z
  .object({
    schemaVersion: z.literal('1.0').default('1.0'),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/)
      .default('USD'),
    locale: z.enum(['en', 'ur', 'es', 'nl', 'ar']).default('en'),
    sections: z.array(WidgetSectionSchema).max(20).default([]),
    fields: z.array(WidgetFieldSchema).max(100).default([]),
    pricing: WidgetPricingSchema.default({
      mode: 'per_unit',
      unitRate: 0,
      baseFee: 0,
      rangeSpreadPercent: 0,
    }),
    results: WidgetResultsSchema.default({
      headline: 'Estimated quote',
      showBreakdown: true,
      showRange: false,
      ctaLabel: 'Get my exact quote',
    }),
    branding: WidgetBrandingSchema.default({
      primaryColor: '#111827',
      accentColor: '#2563EB',
      showPoweredBy: true,
    }),
    leadCapture: WidgetLeadCaptureSchema.default({
      enabled: true,
      channel: 'inbox',
      requireConsent: true,
      consentText: 'I agree to be contacted regarding this estimate.',
    }),
  })
  .strict();

export type UniversalWidgetConfig = z.infer<typeof UniversalWidgetConfigSchema>;

export function getUniversalWidgetJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(UniversalWidgetConfigSchema) as Record<string, unknown>;
}

export interface SampleSimulationResult {
  isSample: true;
  sideEffectsRecorded: false;
  currency: string;
  subtotal: number;
  total: number;
  rangeMin: number | null;
  rangeMax: number | null;
  breakdown: { label: string; amount: number }[];
  validationErrors: { fieldId: string; message: string }[];
}

export function evaluateSampleWidget(
  rawConfig: Record<string, unknown>,
  inputs: Record<string, unknown>,
): SampleSimulationResult {
  const parsed = UniversalWidgetConfigSchema.safeParse(rawConfig);
  const config: UniversalWidgetConfig = parsed.success
    ? parsed.data
    : UniversalWidgetConfigSchema.parse({});

  const validationErrors: { fieldId: string; message: string }[] = [];
  const breakdown: { label: string; amount: number }[] = [];

  for (const field of config.fields) {
    const val = inputs[field.id] ?? field.defaultValue;
    if (
      field.required &&
      (val === undefined || val === null || String(val).trim() === '')
    ) {
      validationErrors.push({
        fieldId: field.id,
        message: `${field.label} is required`,
      });
      continue;
    }
    if (
      (field.type === 'number' || field.type === 'range') &&
      val !== undefined &&
      val !== null
    ) {
      const num = Number(val);
      if (!Number.isFinite(num)) {
        validationErrors.push({
          fieldId: field.id,
          message: `${field.label} must be a valid number`,
        });
      } else {
        if (field.min !== undefined && num < field.min) {
          validationErrors.push({
            fieldId: field.id,
            message: `${field.label} must be at least ${field.min}`,
          });
        }
        if (field.max !== undefined && num > field.max) {
          validationErrors.push({
            fieldId: field.id,
            message: `${field.label} must be at most ${field.max}`,
          });
        }
      }
    }
  }

  let subtotal = 0;
  const unitField =
    config.fields.find((f) => f.id === config.pricing.unitFieldId) ??
    config.fields.find((f) => f.type === 'number' || f.type === 'range');

  const rawQty = unitField ? inputs[unitField.id] ?? unitField.defaultValue ?? 0 : 0;
  const qty = Number.isFinite(Number(rawQty)) ? Math.max(0, Number(rawQty)) : 0;

  if (config.pricing.mode === 'tiered' && config.pricing.tiers?.length) {
    const tier =
      config.pricing.tiers.find((t) => t.upTo === null || qty <= t.upTo) ??
      config.pricing.tiers[config.pricing.tiers.length - 1];
    if (tier) {
      const lineAmount = Math.round(qty * tier.unitRate * 100) / 100;
      subtotal += lineAmount;
      breakdown.push({ label: `${qty} units @ ${tier.unitRate}`, amount: lineAmount });
    }
  } else if (config.pricing.unitRate > 0 && qty > 0) {
    const lineAmount = Math.round(qty * config.pricing.unitRate * 100) / 100;
    subtotal += lineAmount;
    breakdown.push({
      label: `${unitField?.label ?? 'Quantity'} (${qty})`,
      amount: lineAmount,
    });
  }

  if (config.pricing.baseFee > 0) {
    subtotal += config.pricing.baseFee;
    breakdown.push({ label: 'Base fee', amount: config.pricing.baseFee });
  }

  for (const field of config.fields) {
    if (!field.options?.length) continue;
    const selected = inputs[field.id] ?? field.defaultValue;
    const selectedValues = Array.isArray(selected)
      ? selected.map(String)
      : selected !== undefined && selected !== null
        ? [String(selected)]
        : [];
    for (const opt of field.options) {
      if (selectedValues.includes(opt.value) && opt.priceDelta) {
        subtotal += opt.priceDelta;
        breakdown.push({ label: opt.label, amount: opt.priceDelta });
      }
    }
  }

  const total = Math.round(subtotal * 100) / 100;
  const spread = config.pricing.rangeSpreadPercent;
  const rangeMin =
    config.results.showRange && spread > 0
      ? Math.round(total * (1 - spread / 100) * 100) / 100
      : null;
  const rangeMax =
    config.results.showRange && spread > 0
      ? Math.round(total * (1 + spread / 100) * 100) / 100
      : null;

  return {
    isSample: true,
    sideEffectsRecorded: false,
    currency: config.currency,
    subtotal: total,
    total,
    rangeMin,
    rangeMax,
    breakdown,
    validationErrors,
  };
}
