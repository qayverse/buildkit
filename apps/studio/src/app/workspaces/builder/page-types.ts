export type Field = {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  defaultValue?: string | number | boolean | string[];
  step?: number;
  min?: number;
  max?: number;
  options?: { value: string; label: string; priceDelta?: number }[];
};
export type Config = Record<string, unknown> & {
  fields: Field[];
  currency?: string;
  pricing?: Record<string, unknown>;
  sections?: { id: string; title: string; fieldIds: string[] }[];
  branding?: Record<string, unknown>;
  results?: Record<string, unknown>;
  leadCapture?: Record<string, unknown>;
};
