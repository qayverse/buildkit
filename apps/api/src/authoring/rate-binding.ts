import { BadRequestException } from "@nestjs/common";
import type { RateItemDto } from "../common/contracts";
import {
  UniversalWidgetConfigSchema,
  type UniversalWidgetConfig,
} from "../widgets/universal-widget.schema";

const normalized = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/[\s_-]+/g, " ");

// Only explicit, unambiguous mappings are allowed. Never infer a formula or tier.
export function bindReviewedRates(
  raw: unknown,
  rates: RateItemDto[],
): UniversalWidgetConfig {
  const fail = (message: string): never => {
    throw new BadRequestException({
      code: "RATE_BINDING_REVIEW_REQUIRED",
      message,
    });
  };
  // Onboarding retains private discovery metadata beside the canonical schema.
  // It must not enter a new publishable version or prevent reviewed price edits.
  const candidate =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? Object.fromEntries(
          Object.entries(raw).filter(
            ([key]) => !["onboardingAnswers", "whatsappNumber"].includes(key),
          ),
        )
      : raw;
  const parsed = UniversalWidgetConfigSchema.safeParse(candidate);
  if (!parsed.success)
    return fail(
      "The saved tool configuration needs review in the builder before rates can be applied.",
    );
  const config = parsed.data;
  if (
    new Set(rates.map((rate) => rate.id)).size !== rates.length ||
    !rates.length
  )
    return fail("Choose at least one rate with unique IDs.");
  if (
    rates.some((rate) => rate.minQty !== undefined || rate.maxQty !== undefined)
  )
    return fail("Quantity-restricted rates need manual review in the builder.");
  if (!["per_unit", "package"].includes(config.pricing.mode))
    return fail(
      "Formula and tiered pricing require manual review in the builder.",
    );
  if (
    config.wedding &&
    rates.some(
      (r) =>
        !config.fields
          .filter((f) => ["menu", "extras"].includes(f.id))
          .some((f) =>
            f.options?.some(
              (o) =>
                normalized(o.value) === normalized(r.label) ||
                normalized(o.value) === normalized(r.id),
            ),
          ),
    )
  )
    return fail(
      "Match each row to a menu or extra. Set hall hire in the builder.",
    );
  const used = new Set<string>();
  const fields = config.fields.map((field) => ({
    ...field,
    options: field.options?.map((option) => {
      const keys = new Set([
        normalized(option.value),
        normalized(option.label),
      ]);
      const matches = rates.filter(
        (rate) =>
          keys.has(normalized(rate.id)) || keys.has(normalized(rate.label)),
      );
      if (matches.length > 1)
        return fail(
          "More than one rate matches an option. Make rate labels unique before applying.",
        );
      const match = matches[0];
      if (!match) return option;
      if (used.has(match.id))
        return fail(
          "A rate matches more than one option. Review the tool mapping in the builder.",
        );
      used.add(match.id);
      return { ...option, priceDelta: match.rate };
    }),
  }));
  if (used.size) {
    if (used.size !== rates.length)
      return fail(
        "Some rates do not match a tool option. Review the labels before applying.",
      );
    return UniversalWidgetConfigSchema.parse({ ...config, fields });
  }
  const rate = rates[0];
  if (rates.length !== 1 || !rate || config.pricing.mode !== "per_unit")
    return fail(
      "No unique rate mapping was found. Use matching option labels, or one rate for a per-unit tool.",
    );
  const quantity =
    config.fields.find((field) => field.id === config.pricing.unitFieldId) ??
    config.fields.find(
      (field) => field.type === "number" || field.type === "range",
    );
  if (!quantity || !["number", "range"].includes(quantity.type))
    return fail(
      "Choose a numeric quantity field before applying a per-unit rate.",
    );
  return UniversalWidgetConfigSchema.parse({
    ...config,
    pricing: {
      ...config.pricing,
      unitFieldId: quantity.id,
      unitRate: rate.rate,
    },
  });
}
