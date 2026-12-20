import { businessStarters } from "./business-starters";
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
      "Recommend a package based on the customer’s budget and explain why it fits.",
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
  {
    id: "vinyl-banner",
    title: "Vinyl banner",
    description:
      "Price by area with a one square metre minimum. Check artwork and mounting separately.",
    industryIds: ["printing", "design"],
    goal: "estimate",
    unit: "Width (m)",
    defaultCurrency: "USD",
    pricingModels: ["package"],
    version: "1.0.0",
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "width",
          label: "Width (m)",
          type: "number",
          required: true,
          min: 0.1,
          max: 3,
          defaultValue: 2,
        },
        {
          id: "height",
          label: "Height (m)",
          type: "number",
          required: true,
          min: 0.1,
          max: 15,
          defaultValue: 1.5,
        },
        {
          id: "eyelets",
          label: "Add eyelets",
          type: "boolean",
          defaultValue: false,
        },
      ],
      pricing: {
        mode: "formula",
        formula: "max(1,width * height) * 18 + if(eyelets,6,0)",
        decimals: 2,
      },
      results: {
        headline: "Banner estimate",
        ctaLabel: "Ask for confirmation",
      },
      validationRules: [],
    },
  },
  {
    id: "buffet-trays",
    title: "Buffet tray order",
    description:
      "Each tray serves 12. Round up to full trays and choose delivery or collection.",
    industryIds: ["events", "catering"],
    goal: "estimate",
    unit: "Guests",
    defaultCurrency: "USD",
    pricingModels: ["package"],
    version: "1.0.0",
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "guests",
          label: "Guests",
          type: "number",
          required: true,
          min: 1,
          max: 1000,
          defaultValue: 25,
        },
        {
          id: "portions",
          label: "Servings per guest",
          type: "number",
          required: true,
          min: 1,
          max: 10,
          defaultValue: 1,
        },
        {
          id: "delivery",
          label: "Include delivery",
          type: "boolean",
          defaultValue: false,
        },
      ],
      pricing: {
        mode: "formula",
        formula: "ceil(guests * portions / 12) * 48 + if(delivery,25,0)",
        decimals: 2,
      },
      results: {
        headline: "Tray order estimate",
        ctaLabel: "Ask for confirmation",
      },
      validationRules: [
        {
          id: "wholeguests",
          fieldId: "guests",
          condition: "floor(guests) == guests",
          message: "Enter a whole number for Guests.",
        },
        {
          id: "wholeportions",
          fieldId: "portions",
          condition: "floor(portions) == portions",
          message: "Enter a whole number for Servings per guest.",
        },
      ],
    },
  },
  {
    id: "gift-pack",
    title: "Corporate gift boxes",
    description:
      "Compare standard and large gift boxes with optional wrapping. Delivery is separate.",
    industryIds: ["retail", "ecommerce"],
    goal: "estimate",
    unit: "Gift boxes",
    defaultCurrency: "USD",
    pricingModels: ["package"],
    version: "1.0.0",
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "boxes",
          label: "Gift boxes",
          type: "number",
          required: true,
          min: 1,
          max: 500,
          defaultValue: 12,
        },
        {
          id: "large",
          label: "Large box",
          type: "boolean",
          defaultValue: false,
        },
        {
          id: "wrap",
          label: "Gift wrap each box",
          type: "boolean",
          defaultValue: false,
        },
      ],
      pricing: {
        mode: "formula",
        formula: "boxes * (if(large,28,18) + if(wrap,2,0))",
        decimals: 2,
      },
      results: {
        headline: "Gift boxes before delivery",
        ctaLabel: "Ask for confirmation",
      },
      validationRules: [
        {
          id: "wholeboxes",
          fieldId: "boxes",
          condition: "floor(boxes) == boxes",
          message: "Enter a whole number for Gift boxes.",
        },
      ],
    },
  },
  {
    id: "paint-labour",
    title: "Room painting labour",
    description:
      "Estimate labour for four walls and an optional ceiling. Materials excluded. No deduction for doors or windows.",
    industryIds: ["construction", "services"],
    goal: "estimate",
    unit: "Length (m)",
    defaultCurrency: "USD",
    pricingModels: ["package"],
    version: "1.0.0",
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "length",
          label: "Length (m)",
          type: "number",
          required: true,
          min: 0.1,
          max: 50,
          defaultValue: 5,
        },
        {
          id: "width",
          label: "Width (m)",
          type: "number",
          required: true,
          min: 0.1,
          max: 50,
          defaultValue: 4,
        },
        {
          id: "height",
          label: "Wall height (m)",
          type: "number",
          required: true,
          min: 0.1,
          max: 10,
          defaultValue: 3,
        },
        {
          id: "coats",
          label: "Paint coats",
          type: "number",
          required: true,
          min: 1,
          max: 5,
          defaultValue: 2,
        },
        {
          id: "ceiling",
          label: "Include ceiling",
          type: "boolean",
          defaultValue: false,
        },
      ],
      pricing: {
        mode: "formula",
        formula:
          "(2 * (length + width) * height + if(ceiling,length * width,0)) * coats * 3",
        decimals: 2,
      },
      results: { headline: "Labour only", ctaLabel: "Ask for confirmation" },
      validationRules: [
        {
          id: "wholecoats",
          fieldId: "coats",
          condition: "floor(coats) == coats",
          message: "Enter a whole number for Paint coats.",
        },
      ],
    },
  },
  {
    id: "wedding-marquee",
    version: "1.0.0",
    title: "Noor Marquee · Wedding package",
    description:
      "Lahore wedding demo for 150–800 guests. Compare menus, venue hire and extras. Replace the sample rates before sharing.",
    goal: "quote",
    industryIds: ["events", "catering", "hospitality"],
    unit: "guests",
    defaultCurrency: "PKR",
    pricingModels: ["per_unit"],
    defaultConfig: {
      schemaVersion: "1.0",
      wedding: true,
      fields: [
        {
          id: "event",
          label: "Event",
          type: "select",
          required: true,
          defaultValue: "Walima",
          options: [
            { label: "Nikah", value: "Nikah" },
            { label: "Mehndi", value: "Mehndi" },
            { label: "Barat", value: "Barat" },
            { label: "Walima", value: "Walima" },
            { label: "Corporate event", value: "Corporate event" },
          ],
        },
        { id: "date", label: "Event date", type: "text", required: true },
        {
          id: "slot",
          label: "Time",
          type: "select",
          required: true,
          defaultValue: "Evening",
          options: [
            { label: "Day", value: "Day" },
            { label: "Evening", value: "Evening" },
          ],
        },
        {
          id: "guests",
          label: "Guests",
          type: "number",
          min: 150,
          max: 800,
          step: 1,
          required: true,
          defaultValue: 300,
        },
        {
          id: "menu",
          label: "2 · Menu per guest",
          type: "radio",
          required: true,
          defaultValue: "Gold",
          options: [
            {
              label: "Classic",
              value: "Classic",
              priceDelta: 1850,
              description:
                "Chicken qorma, biryani, naan, salad, raita and sweet",
            },
            {
              label: "Gold",
              value: "Gold",
              priceDelta: 2650,
              description:
                "Chicken qorma, biryani, kebab, naan, salad, raita, sweet and soft drink",
            },
            {
              label: "Premium",
              value: "Premium",
              priceDelta: 3900,
              description:
                "Mutton qorma, biryani, kebab, fish, naan, salad, raita, sweet and soft drink",
            },
          ],
        },
        {
          id: "extras",
          label: "3 · Optional extras",
          type: "multi_select",
          required: false,
          defaultValue: [],
          options: [
            {
              label: "Premium decor",
              value: "Premium decor",
              priceDelta: 75000,
            },
            { label: "Sound system", value: "Sound system", priceDelta: 25000 },
            {
              label: "Valet parking",
              value: "Valet parking",
              priceDelta: 20000,
            },
            {
              label: "Live chaat counter",
              value: "Live chaat counter",
              priceDelta: 45000,
            },
            {
              label: "Generator backup",
              value: "Generator backup",
              priceDelta: 35000,
            },
          ],
        },
      ],
      pricing: {
        mode: "per_unit",
        unitFieldId: "guests",
        unitRate: 0,
        baseFee: 150000,
        decimals: 2,
      },
      leadCapture: {
        enabled: true,
        direct: true,
        channel: "inbox",
        consentText: "I agree that the venue may contact me about this event.",
      },
      results: {
        headline: "Estimated package",
        ctaLabel: "5 · Ask about availability",
      },
    },
  },
  {
    id: "solar-package-demo",
    title: "Solar System Calculator",
    version: "1.0.0",
    description:
      "Illustrative PKR packages by bill band and battery choice. An installer must confirm sizing and pricing.",
    goal: "estimate",
    industryIds: ["solar", "energy", "installation"],
    unit: "kW",
    pricingModels: ["package"],
    defaultCurrency: "PKR",
    defaultConfig: {
      schemaVersion: "1.0",
      fields: [
        {
          id: "monthlyBill",
          label: "Monthly electricity bill (PKR)",
          type: "number",
          min: 1,
          max: 500000,
          required: true,
          defaultValue: 25000,
        },
        {
          id: "backupRequired",
          label: "Battery backup required?",
          type: "boolean",
          defaultValue: false,
        },
      ],
      derivedVariables: [
        { id: "sampleKW", formula: "ceil(monthlyBill / 5000)" },
      ],
      pricing: {
        mode: "formula",
        formula: "sampleKW * 100000 + if(backupRequired, 250000, 0)",
        decimals: 0,
      },
      leadCapture: { enabled: true, channel: "inbox", direct: true },
      results: {
        headline: "Illustrative solar package",
        ctaLabel: "Request a quote",
        showBreakdown: false,
      },
    },
  },
  ...businessStarters,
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
