import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import {
  UniversalWidgetConfigSchema,
  type UniversalWidgetConfig,
} from "../widgets/universal-widget.schema";

const templateIds = [
  "printing-quote",
  "event-budget",
  "shipping-estimate",
  "product-finder",
  "eligibility-check",
  "product-pricing",
  "solar-estimator",
];
const amount = z.string().regex(/^\d{1,6}(\.\d{1,2})?$/);
const StudioPricing = z
  .object({
    version: z.literal(1),
    template: z.number().int().min(0).max(6),
    rate: amount.refine((value) => Number(value) > 0),
    fee: amount,
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
  })
  .passthrough();

export function onboardingConfig(
  templateId: string,
  defaults: Record<string, unknown>,
  answers: Record<string, unknown>,
  currency: string,
  title: string,
  whatsappNumber?: string,
): UniversalWidgetConfig {
  if (!answers.studio)
    return UniversalWidgetConfigSchema.parse({ ...defaults, currency });
  const parsed = StudioPricing.safeParse(answers.studio);
  if (!parsed.success || templateIds[parsed.data.template] !== templateId)
    throw new BadRequestException({
      code: "INVALID_STUDIO_SETUP",
      message: "Review the selected template and rates before completing setup",
    });
  const setup = parsed.data;
  const rate = Number(setup.rate),
    fee = Number(setup.fee);
  if (setup.template === 4 && !Number.isInteger(rate))
    throw new BadRequestException({
      code: "INVALID_MINIMUM",
      message: "Eligibility minimum must be a whole number",
    });
  const decision = setup.template === 3 || setup.template === 4;
  return UniversalWidgetConfigSchema.parse({
    currency,
    locale: "en",
    fields: [
      {
        id: "quantity",
        label: "Quantity",
        type: "number",
        required: true,
        min: 1,
        max: 999999,
        defaultValue: 100,
      },
    ],
    sections: [{ id: "main", title, fieldIds: ["quantity"] }],
    pricing: {
      mode: "per_unit",
      unitFieldId: "quantity",
      unitRate: decision ? 0 : rate,
      baseFee: decision ? 0 : fee,
      roundingMode: "half_up",
      decimals: 2,
    },
    branding: {
      primaryColor: setup.color,
      accentColor: setup.color,
      showPoweredBy: true,
    },
    leadCapture: {
      enabled: true,
      channel: whatsappNumber ? "whatsapp" : "inbox",
      whatsappNumber,
      requireConsent: true,
      consentText: "I agree to be contacted regarding this estimate.",
    },
    ...(decision
      ? {
          decisionRules: [
            {
              id: "matching",
              condition: "quantity >= " + setup.rate,
              outcomeType: setup.template === 4 ? "eligible" : "recommend",
              label: setup.template === 4 ? "Eligible" : "Premium option",
              explanation: "Matches the business threshold.",
            },
            {
              id: "otherwise",
              condition: "quantity < " + setup.rate,
              outcomeType: setup.template === 4 ? "ineligible" : "recommend",
              label:
                setup.template === 4 ? "Below minimum" : "Essential option",
              explanation: "Below the business threshold.",
            },
          ],
        }
      : {}),
  });
}
