import type { TemplateGoal, TemplateSummaryDto } from '../common/contracts';

export interface SystemTemplateVersion extends TemplateSummaryDto {
  pricingModels: ('per_unit' | 'tiered' | 'package')[];
  defaultConfig: Record<string, unknown>;
}

export const SYSTEM_TEMPLATES: readonly SystemTemplateVersion[] = [
  {
    id: 'printing-quote',
    version: '1.0.0',
    title: 'Printing quote',
    description: 'Charge by copy, paper type, and setup costs.',
    goal: 'quote',
    industryIds: ['printing', 'design', 'agency'],
    unit: 'copies',
    defaultCurrency: 'USD',
    pricingModels: ['per_unit', 'tiered'],
    defaultConfig: {
      fields: [
        { id: 'quantity', label: 'Quantity (copies)', type: 'number', min: 1, defaultValue: 100 },
        { id: 'setupFee', label: 'Include express setup', type: 'boolean', defaultValue: false },
      ],
      pricing: { unitRate: 0.2, setupFee: 10 },
    },
  },
  {
    id: 'solar-estimator',
    version: '1.0.0',
    title: 'Solar system estimator',
    description: 'Recommend system size and estimate price from electricity bill and backup needs.',
    goal: 'quote',
    industryIds: ['solar', 'energy', 'construction'],
    unit: 'kW',
    defaultCurrency: 'PKR',
    pricingModels: ['per_unit', 'package'],
    defaultConfig: {
      fields: [
        { id: 'monthlyBill', label: 'Monthly electricity bill', type: 'number', min: 1000, defaultValue: 35000 },
        { id: 'backupRequired', label: 'Include battery backup', type: 'boolean', defaultValue: true },
      ],
      pricing: { pricePerKw: 150000, batteryPackageFee: 250000 },
    },
  },
  {
    id: 'event-budget',
    version: '1.0.0',
    title: 'Event & marquee budget',
    description: 'Price each guest and include venue or menu packages.',
    goal: 'quote',
    industryIds: ['events', 'catering', 'hospitality'],
    unit: 'guests',
    defaultCurrency: 'PKR',
    pricingModels: ['per_unit', 'package'],
    defaultConfig: {
      fields: [
        { id: 'guests', label: 'Guest count', type: 'number', min: 10, defaultValue: 200 },
        { id: 'includeVenue', label: 'Include marquee hall', type: 'boolean', defaultValue: true },
      ],
      pricing: { perGuestRate: 2500, venueFee: 150000 },
    },
  },
  {
    id: 'shipping-estimate',
    version: '1.0.0',
    title: 'Shipping estimator',
    description: 'Combine weight or distance with a handling fee.',
    goal: 'estimate',
    industryIds: ['logistics', 'ecommerce', 'retail'],
    unit: 'kg',
    defaultCurrency: 'USD',
    pricingModels: ['per_unit', 'tiered'],
    defaultConfig: {
      fields: [
        { id: 'weightKg', label: 'Package weight (kg)', type: 'number', min: 1, defaultValue: 5 },
      ],
      pricing: { ratePerKg: 5, handlingFee: 3 },
    },
  },
  {
    id: 'product-finder',
    version: '1.0.0',
    title: 'Product finder',
    description: 'Match a customer budget and preferences to the right option.',
    goal: 'recommend',
    industryIds: ['retail', 'ecommerce', 'services', 'design'],
    unit: 'budget',
    defaultCurrency: 'USD',
    pricingModels: ['package'],
    defaultConfig: {
      fields: [
        { id: 'budget', label: 'Target budget', type: 'number', min: 1, defaultValue: 100 },
      ],
      pricing: { premiumThreshold: 100 },
    },
  },
  {
    id: 'eligibility-check',
    version: '1.0.0',
    title: 'Eligibility check',
    description: 'Verify minimum order or service qualification rules.',
    goal: 'eligibility',
    industryIds: ['services', 'retail', 'finance', 'other'],
    unit: 'items',
    defaultCurrency: 'USD',
    pricingModels: ['per_unit', 'package'],
    defaultConfig: {
      fields: [
        { id: 'items', label: 'Order quantity', type: 'number', min: 1, defaultValue: 10 },
      ],
      pricing: { minimumItems: 10 },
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
