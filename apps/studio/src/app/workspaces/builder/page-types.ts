export type Field = {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  defaultValue?: string | number | boolean | string[];
  step?: number;
  rate?: number;
  chargeBy?: string;
  calendar?: true;
  min?: number;
  max?: number;
  options?: {
    value: string;
    label: string;
    description?: string;
    priceDelta?: number;
  }[];
};
export type Config = Record<string, unknown> & {
  fields: Field[];
  manual?: {
    feeLabel: string;
    decision?: {
      field: string;
      minimum: number;
      tiers?: {
        minimum: number;
        label: string;
        explanation: string;
        eligible: boolean;
      }[];
      above: { label: string; explanation: string };
      below: { label: string; explanation: string };
    };
  };
  currency?: string;
  pricing?: Record<string, unknown>;
  derivedVariables?: { id: string; formula: string }[];
  sections?: { id: string; title: string; fieldIds: string[] }[];
  branding?: Record<string, unknown>;
  results?: Record<string, unknown>;
  leadCapture?: Record<string, unknown>;
};
