import { z } from "zod";
import { Catalogue, Tier, Limits } from "./contracts";
// Development fixtures only. Commercial prices/limits require owner approval.
const defaults = Catalogue.parse([
  {
    id: "free",
    name: "Free",
    description: "Explore your first customer experiences",
    currency: "USD",
    monthly: 0,
    yearly: 0,
    features: [
      "10 saved tools",
      "1 published tool",
      "10 AI credits monthly",
      "100 monthly inquiries",
      "5 team seats",
    ],
    limits: {
      widgets: 10,
      published: 1,
      aiCredits: 10,
      leads: 100,
      seats: 5,
      brandingRemoval: false,
    },
  },
  {
    id: "creator",
    name: "Creator",
    description: "A focused toolkit for independent creators",
    currency: "USD",
    monthly: 900,
    yearly: 9000,
    features: [
      "50 saved tools",
      "10 published tools",
      "100 AI credits monthly",
      "1,000 monthly inquiries",
      "BuildKit branding included",
    ],
    limits: {
      widgets: 50,
      published: 10,
      aiCredits: 100,
      leads: 1000,
      seats: 5,
      brandingRemoval: false,
    },
  },
  {
    id: "business",
    name: "Business",
    description: "More capacity for a growing business",
    currency: "USD",
    monthly: 2900,
    yearly: 29000,
    features: [
      "200 saved tools",
      "50 published tools",
      "500 AI credits monthly",
      "10,000 monthly inquiries",
      "15 team seats",
    ],
    limits: {
      widgets: 200,
      published: 50,
      aiCredits: 500,
      leads: 10000,
      seats: 15,
      brandingRemoval: true,
    },
  },
  {
    id: "agency",
    name: "Agency",
    description: "Manage a wider portfolio with your team",
    currency: "USD",
    monthly: 6900,
    yearly: 69000,
    features: [
      "1,000 saved tools",
      "250 published tools",
      "2,000 AI credits monthly",
      "100,000 monthly inquiries",
      "30 team seats",
    ],
    limits: {
      widgets: 1000,
      published: 250,
      aiCredits: 2000,
      leads: 100000,
      seats: 30,
      brandingRemoval: true,
    },
  },
  {
    id: "white_label",
    name: "White-label",
    description: "Flexible capacity and a brand-first experience",
    currency: "USD",
    monthly: 12900,
    yearly: 129000,
    features: [
      "2,500 saved and 1,000 published tools",
      "5,000 AI credits and 250,000 monthly inquiries",
      "50 team seats",
      "Remove BuildKit branding",
    ],
    limits: {
      widgets: 2500,
      published: 1000,
      aiCredits: 5000,
      leads: 250000,
      seats: 50,
      brandingRemoval: true,
    },
  },
]);

export function configuredCatalogue() {
  const live = process.env.NODE_ENV === "production";
  const rawPrices =
    (live
      ? process.env.BILLING_LIVE_PRICES_JSON
      : process.env.BILLING_LOCAL_PRICES_JSON) ||
    process.env.BILLING_PRICES_JSON ||
    "{}";
  const rawLimits =
    (live
      ? process.env.BILLING_LIVE_LIMITS_JSON
      : process.env.BILLING_LOCAL_LIMITS_JSON) ||
    process.env.BILLING_LIMITS_JSON ||
    "{}";
  const prices = z
    .partialRecord(
      Tier,
      z
        .object({
          monthly: z.number().int().nonnegative(),
          yearly: z.number().int().nonnegative(),
        })
        .strict(),
    )
    .parse(JSON.parse(rawPrices));
  const limits = z.partialRecord(Tier, Limits).parse(JSON.parse(rawLimits));
  return Catalogue.parse(
    defaults.map((plan) => ({
      ...plan,
      ...prices[plan.id],
      currency: process.env.BILLING_CURRENCY ?? plan.currency,
      limits: limits[plan.id] ?? plan.limits,
      features: (() => {
        const value = limits[plan.id] ?? plan.limits;
        const count = (number: number | null) =>
          number === null ? "Unlimited" : number.toLocaleString("en-US");
        return [
          count(value.widgets) + " saved tools",
          count(value.published) + " published tools",
          count(value.aiCredits) + " monthly AI credits",
          count(value.leads) + " monthly inquiries",
          value.seats + " team seats",
          value.brandingRemoval
            ? "Remove BuildKit branding"
            : "BuildKit branding included",
        ];
      })(),
    })),
  );
}
export const localCatalogue = defaults;
