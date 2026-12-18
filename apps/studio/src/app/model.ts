import { validCards } from "./resources/data";
import {
  Sun,
  Calculator,
  Package,
  Printer,
  Truck,
  ClipboardCheck,
  Compass,
} from "lucide-react";
export const templates = [
  {
    title: "Printing quote",
    goal: "Give a quote",
    why: "Charge by copy and include setup costs.",
    unit: "copies",
    icon: Printer,
  },
  {
    title: "Event budget",
    goal: "Give a quote",
    why: "Price each guest and add venue costs.",
    unit: "guests",
    icon: Calculator,
  },
  {
    title: "Shipping estimate",
    goal: "Estimate costs",
    why: "Combine weight with a handling fee.",
    unit: "kg",
    icon: Truck,
  },
  {
    title: "Product finder",
    goal: "Recommend a product",
    why: "Match a customer budget to two options.",
    unit: "budget",
    icon: Compass,
  },
  {
    title: "Eligibility check",
    goal: "Check eligibility",
    why: "Check an order against a minimum quantity.",
    unit: "items",
    icon: ClipboardCheck,
  },
  {
    title: "Product pricing",
    goal: "Estimate costs",
    why: "Estimate a bulk order with one fixed fee.",
    unit: "items",
    icon: Package,
  },
  {
    title: "Solar system estimator",
    goal: "Give a quote",
    why: "Estimate installation costs by system size.",
    unit: "kW",
    icon: Sun,
  },
];
export const initial = {
  business: "Forma Studio",
  industry: "Design",
  name: "",
  template: 0,
  rate: "0.20",
  fee: "10",
  step: 0,
};
export type Draft = typeof initial & { currency?: string };
export type Tool = Draft & {
  publication?: import("./publishing/release").Publication;
  rateSource?: { card: string; version: string; row: string };
  rules?: import("./rules/engine").Rules;
  builder?: import("./builder/document").Document;
  archived?: boolean;
  history?: { name: string; rate: string; fee: string; at: string }[];
  savedAt?: string;
  setup?: import("./onboarding/discovery").Setup;
  id: string;
  live: boolean;
  views: number;
  leads: number;
};
function sample(
  name: string,
  template: number,
  views: number,
  leads: number,
  rate: string,
  fee: string,
): Tool {
  return {
    ...initial,
    id: name,
    template,
    name,
    views,
    leads,
    rate,
    fee,
    live: views > 0,
  };
}
export const examples = [
  sample("Print cost calculator", 0, 5670, 212, "0.20", "10"),
  sample("Product finder", 3, 4130, 164, "100", "0"),
  sample("Event quote builder", 1, 0, 0, "75", "500"),
  sample("Shipping estimator", 2, 3040, 110, "5", "3"),
];
export function valid(d: Draft) {
  return Boolean(
    d.business.trim() &&
    d.name.trim() &&
    /^\d{1,6}(\.\d{1,2})?$/.test(d.rate) &&
    Number(d.rate) > 0 &&
    (d.template === 3 ||
      d.template === 4 ||
      /^\d{1,6}(\.\d{1,2})?$/.test(d.fee)) &&
    (d.template !== 4 || Number.isInteger(Number(d.rate))),
  );
}
export function result(d: Draft, value: string) {
  if (!valid(d) || !/^\d{1,6}$/.test(value) || Number(value) < 1)
    return "Enter a whole number from 1 to 999,999.";
  if (d.template === 3)
    return Number(value) >= Number(d.rate)
      ? "Premium option"
      : "Essential option";
  if (d.template === 4)
    return Number(value) >= Number(d.rate) ? "Eligible" : "Below minimum";
  const cents = (s: string) => {
    const [a, b = ""] = s.split(".");
    return Number(a) * 100 + Number(b.padEnd(2, "0"));
  };
  const amount = cents(d.rate) * Number(value) + cents(d.fee);
  return (
    (d.currency && d.currency !== "USD" ? d.currency + " " : "$") +
    Math.floor(amount / 100).toLocaleString("en-US") +
    "." +
    String(amount % 100).padStart(2, "0")
  );
}
export const setupKey = "buildkit.onboarding.v1";
export const storageKey = "buildkit.studio.local.1";
export const defaults = {
  draft: initial,
  tools: [] as Tool[],
  business: initial.business,
  industry: initial.industry,
  started: false,
  samples: true,
};
export type Workspace = typeof defaults & {
  configuration?: import("./settings/configuration").Configuration;
  favorites?: number[];
  rateCards?: import("./resources/data").RateCard[];
};
export function readWorkspace(): Workspace {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return defaults;
  const data: Workspace = JSON.parse(raw);
  const check = (d: Draft) =>
    Object.entries(initial).every(
      ([key, value]) => typeof Reflect.get(d, key) === typeof value,
    ) &&
    Number.isInteger(d.template) &&
    !!templates[d.template] &&
    Number.isInteger(d.step) &&
    d.step >= 0 &&
    d.step <= 3;
  if (
    (data.favorites !== undefined &&
      (!Array.isArray(data.favorites) ||
        data.favorites.some((i) => !Number.isInteger(i) || !templates[i]))) ||
    (data.rateCards !== undefined && !validCards(data.rateCards)) ||
    typeof data.business !== "string" ||
    typeof data.industry !== "string" ||
    typeof data.samples !== "boolean" ||
    typeof data.started !== "boolean" ||
    !check(data.draft) ||
    !Array.isArray(data.tools) ||
    !data.tools.every(
      (t) =>
        check(t) &&
        valid(t) &&
        typeof t.id === "string" &&
        (t.archived === undefined || typeof t.archived === "boolean") &&
        (t.history === undefined ||
          (Array.isArray(t.history) &&
            t.history.every(
              (v) =>
                v &&
                typeof v.name === "string" &&
                typeof v.rate === "string" &&
                typeof v.fee === "string" &&
                typeof v.at === "string",
            ))) &&
        (t.savedAt === undefined ||
          (typeof t.savedAt === "string" &&
            Number.isFinite(Date.parse(t.savedAt)))) &&
        t.live === false &&
        t.views === 0 &&
        t.leads === 0,
    )
  )
    throw Error("Invalid workspace");
  return data;
}
