import type { TemplateGoal, TemplateSummaryDto } from "../common/contracts";

export interface SystemTemplateVersion extends TemplateSummaryDto {
  pricingModels: ("per_unit" | "tiered" | "package")[];
  defaultConfig: Record<string, unknown>;
}

export const SYSTEM_TEMPLATES: readonly SystemTemplateVersion[] = [
  {
    id: "product-pricing",
    version: "1.1.0",
    title: "Product pricing",
    description: "Estimate a bulk order using a unit price and fixed charge.",
    goal: "estimate",
    industryIds: ["retail", "ecommerce", "other"],
    unit: "items",
    defaultCurrency: "USD",
    pricingModels: ["per_unit", "tiered"],
    defaultConfig: {
      schemaVersion: "1.0",
      validationRules: [
        {
          id: "wholeCount",
          fieldId: "quantity",
          condition: "floor(quantity) == quantity",
          message: "Enter a whole number.",
        },
      ],
      fields: [
        {
          id: "quantity",
          label: "Quantity",
          type: "number",
          required: true,
          max: 500,
          step: 1,
          min: 1,
          defaultValue: 100,
        },
      ],
      pricing: {
        mode: "per_unit",
        unitFieldId: "quantity",
        unitRate: 20,
        baseFee: 0,
      },
    },
  },
  {
    id: "printing-quote",
    version: "1.1.0",
    title: "Printing quote",
    description: "Charge by copy with a fixed setup fee.",
    goal: "quote",
    industryIds: ["printing", "design", "agency"],
    unit: "copies",
    defaultCurrency: "USD",
    pricingModels: ["per_unit", "tiered"],
    defaultConfig: {
      validationRules: [
        {
          id: "wholeCopies",
          fieldId: "quantity",
          condition: "floor(quantity) == quantity",
          message: "Enter a whole number of copies.",
        },
      ],
      schemaVersion: "1.0",
      fields: [
        {
          id: "quantity",
          label: "Quantity (copies)",
          required: true,
          step: 1,
          max: 5000,
          type: "number",
          min: 1,
          defaultValue: 100,
        },
      ],
      pricing: {
        mode: "per_unit",
        unitFieldId: "quantity",
        unitRate: 0.2,
        baseFee: 10,
      },
    },
  },
  {
    id: "solar-estimator",
    version: "1.0.0",
    title: "Solar system estimator",
    description:
      "Private example using a sample bill and optional backup. Not for sizing or publication.",
    goal: "quote",
    industryIds: ["solar", "energy", "construction"],
    unit: "kW",
    defaultCurrency: "PKR",
    pricingModels: ["per_unit", "package"],
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "monthlyBill",
          label: "Monthly electricity bill",
          type: "number",
          min: 1000,
          defaultValue: 35000,
        },
        {
          id: "backupRequired",
          label: "Include battery backup",
          type: "boolean",
          defaultValue: true,
        },
      ],
      pricing: {
        mode: "formula",
        formula:
          "max(3, ceil(monthlyBill / 10000)) * 150000 + if(backupRequired, 250000, 0)",
        decimals: 0,
      },
    },
  },
  {
    id: "event-budget",
    version: "1.1.0",
    title: "Event & marquee budget",
    description: "Price each guest with a fixed venue fee.",
    goal: "quote",
    industryIds: ["events", "catering", "hospitality"],
    unit: "guests",
    defaultCurrency: "PKR",
    pricingModels: ["per_unit", "package"],
    defaultConfig: {
      schemaVersion: "1.0",
      validationRules: [
        {
          id: "wholeCount",
          fieldId: "guests",
          condition: "floor(guests) == guests",
          message: "Enter a whole number.",
        },
      ],
      fields: [
        {
          id: "guests",
          label: "Guest count",
          type: "number",
          required: true,
          max: 300,
          step: 1,
          min: 10,
          defaultValue: 200,
        },
      ],
      pricing: {
        mode: "per_unit",
        unitFieldId: "guests",
        unitRate: 2500,
        baseFee: 150000,
      },
    },
  },
  {
    id: "shipping-estimate",
    version: "1.1.0",
    title: "Shipping estimator",
    description:
      "Estimate delivery by weight in kilograms, plus a handling fee.",
    goal: "estimate",
    industryIds: ["logistics", "ecommerce", "retail"],
    unit: "kg",
    defaultCurrency: "USD",
    pricingModels: ["per_unit", "tiered"],
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "weightKg",
          label: "Package weight (kg)",
          type: "number",
          required: true,
          max: 25,
          min: 1,
          defaultValue: 5,
        },
      ],
      pricing: {
        mode: "per_unit",
        unitFieldId: "weightKg",
        unitRate: 5,
        baseFee: 3,
      },
    },
  },
  {
    id: "product-finder",
    version: "1.1.0",
    title: "Product finder",
    description:
      "Try a budget threshold to compare two options in a private example.",
    goal: "recommend",
    industryIds: ["retail", "ecommerce", "services", "design"],
    unit: "budget",
    defaultCurrency: "USD",
    pricingModels: ["package"],
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "budget",
          label: "Target budget",
          type: "number",
          required: true,
          min: 1,
          defaultValue: 100,
        },
      ],
      results: {
        kind: "recommendation",
        headline: "Your match",
        showBreakdown: false,
        ctaLabel: "Contact the team",
      },
      decisionRules: [
        {
          id: "matching",
          condition: "budget >= 100",
          outcomeType: "recommend",
          label: "Premium option",
          explanation: "Your budget covers the upgraded option.",
        },
        {
          id: "otherwise",
          condition: "budget < 100",
          outcomeType: "recommend",
          label: "Essential option",
          explanation: "This option fits a smaller budget.",
        },
      ],
      pricing: {
        mode: "package",
        unitFieldId: "budget",
        unitRate: 0,
        baseFee: 0,
      },
    },
  },
  {
    id: "eligibility-check",
    version: "1.1.0",
    title: "Eligibility check",
    description: "Verify minimum order or service qualification rules.",
    goal: "eligibility",
    industryIds: ["services", "retail", "finance", "other"],
    unit: "items",
    defaultCurrency: "USD",
    pricingModels: ["per_unit", "package"],
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "items",
          label: "Order quantity",
          type: "number",
          required: true,
          min: 1,
          defaultValue: 10,
        },
      ],
      results: {
        kind: "eligibility",
        headline: "Order eligibility",
        showBreakdown: false,
        ctaLabel: "Contact the team",
      },
      decisionRules: [
        {
          id: "matching",
          condition: "items >= 10",
          outcomeType: "eligible",
          label: "Eligible",
          explanation: "Your quantity meets the minimum order.",
        },
        {
          id: "otherwise",
          condition: "items < 10",
          outcomeType: "ineligible",
          label: "Below minimum",
          explanation: "Increase your quantity to meet the minimum order.",
        },
      ],
      pricing: {
        mode: "package",
        unitFieldId: "items",
        unitRate: 0,
        baseFee: 0,
      },
    },
  },
];

export function listSystemTemplates(filter?: {
  industryId?: string;
  goal?: TemplateGoal;
}): TemplateSummaryDto[] {
  return SYSTEM_TEMPLATES.filter((t) => {
    if (filter?.goal && t.goal !== filter.goal) return false;
    if (
      filter?.industryId &&
      !t.industryIds.includes(filter.industryId.toLowerCase())
    ) {
      return false;
    }
    return true;
  }).map((t) => ({
    id: t.id,
    version: t.version,
    title: t.title,
    description: t.description,
    goal: t.goal,
    industryIds: [...t.industryIds],
    unit: t.unit,
    defaultCurrency: t.defaultCurrency,
  }));
}

export function findSystemTemplate(
  templateId: string,
): SystemTemplateVersion | undefined {
  return SYSTEM_TEMPLATES.find((t) => t.id === templateId);
}
