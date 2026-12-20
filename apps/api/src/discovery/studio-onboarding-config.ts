import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import {
  UniversalWidgetConfigSchema,
  type UniversalWidgetConfig,
} from "../widgets/universal-widget.schema";

import { findSystemTemplate } from "./template-catalogue";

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
    templateId: z.string().optional(),
    templateVersion: z.string().optional(),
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
  _title: string,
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
  if (
    (setup.templateId && setup.templateId !== templateId) ||
    (setup.templateVersion &&
      setup.templateVersion !== findSystemTemplate(templateId)?.version)
  )
    throw new BadRequestException(
      "The starting example changed. Review your template again.",
    );
  const rate = Number(setup.rate),
    fee = Number(setup.fee);
  if (setup.template === 4 && !Number.isInteger(rate))
    throw new BadRequestException({
      code: "INVALID_MINIMUM",
      message: "Eligibility minimum must be a whole number",
    });
  const config = UniversalWidgetConfigSchema.parse({ ...defaults, currency });
  const field = config.fields[0];
  if (!field)
    throw new BadRequestException("Choose a template with questions.");
  if (templateId === "product-finder" || templateId === "eligibility-check") {
    config.decisionRules = config.decisionRules?.map((rule) => ({
      ...rule,
      condition: field.id + (rule.id === "matching" ? " >= " : " < ") + rate,
    }));
  } else if (templateId === "solar-estimator") {
    // Old sessions priced an entered system size, not a bill or optional battery.
    // Never silently reinterpret their handling fee as a battery price.
    if (setup.solarPricing !== "bill-and-backup")
      throw new BadRequestException(
        "Review the installation and battery rates before continuing.",
      );
    config.pricing.formula =
      "max(3, ceil(monthlyBill / 10000)) * " +
      rate +
      " + if(backupRequired, " +
      fee +
      ", 0)";
    if (!Number.isInteger(rate) || !Number.isInteger(fee))
      config.pricing.decimals = 2;
  } else {
    config.pricing.unitRate = rate;
    config.pricing.baseFee = fee;
  }
  config.branding = {
    ...config.branding,
    primaryColor: setup.color,
    accentColor: setup.color,
  };
  if (whatsappNumber)
    config.leadCapture = {
      ...config.leadCapture,
      channel: "whatsapp",
      whatsappNumber,
    };
  return UniversalWidgetConfigSchema.parse(config);
}
