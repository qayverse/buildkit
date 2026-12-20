import { describe, it, expect } from "vitest";
import { findSystemTemplate } from "../src/discovery/template-catalogue";
import {
  evaluateSampleWidget,
  UniversalWidgetConfigSchema,
} from "../src/widgets/universal-widget.schema";
import { evaluateWithAddons } from "../src/runtime/evaluate-with-addons";
import { releaseHold } from "../src/common/release-check";
function config(id: string) {
  const t = findSystemTemplate(id)!;
  return UniversalWidgetConfigSchema.parse({
    ...t.defaultConfig,
    currency: t.defaultCurrency,
  });
}
describe("Customer examples", () => {
  const cases: [string, Record<string, number | boolean>, number][] = [
    ["vinyl-banner", { width: 2, height: 1.5, eyelets: true }, 60],
    ["vinyl-banner", { width: 0.5, height: 1, eyelets: false }, 18],
    ["buffet-trays", { guests: 24, portions: 1, delivery: false }, 96],
    ["buffet-trays", { guests: 25, portions: 1, delivery: true }, 169],
    ["gift-pack", { boxes: 12, large: true, wrap: true }, 360],
    ["gift-pack", { boxes: 12, large: false, wrap: false }, 216],
    [
      "paint-labour",
      { length: 5, width: 4, height: 3, coats: 2, ceiling: false },
      324,
    ],
    [
      "paint-labour",
      { length: 5, width: 4, height: 3, coats: 2, ceiling: true },
      444,
    ],
    ["event-budget", { guests: 200 }, 650000],
    ["shipping-estimate", { weightKg: 1.5 }, 10.5],
    ["product-pricing", { quantity: 100 }, 2000],
  ];
  it.each(cases)("%s public and private agree for %j", (id, inputs, total) => {
    const sample = evaluateSampleWidget(config(id), inputs);
    expect(sample.validationErrors).toEqual([]);
    expect(sample.total).toBe(total);
    const live = evaluateWithAddons({
      config: config(id),
      inputs,
      acceptedAddonIds: [],
      declinedAddonIds: [],
    });
    expect(live.total).toBe(total);
    expect(live.outcome).toBeNull();
  });
  it.each([
    "vinyl-banner",
    "buffet-trays",
    "gift-pack",
    "paint-labour",
    "event-budget",
    "shipping-estimate",
    "product-pricing",
  ])("%s rejects a zero order", (id) => {
    const c = config(id);
    const inputs = Object.fromEntries(
      c.fields.map((f) => [f.id, f.defaultValue]),
    );
    inputs[c.fields[0]!.id] = 0;
    expect(
      evaluateSampleWidget(c, inputs).validationErrors.length,
    ).toBeGreaterThan(0);
  });
  it.each(["eligibility-check", "product-finder"])(
    "%s returns an explanation instead of quoting the input",
    (id) => {
      const c = config(id);
      expect(releaseHold(id, c)).toBe("");
      expect(releaseHold(id, {})).toBeTruthy();
      for (const quantity of [1, 105]) {
        const result = evaluateWithAddons({
          config: c,
          inputs: { [c.fields[0]!.id]: quantity },
          acceptedAddonIds: [],
          declinedAddonIds: [],
        });
        expect(result.outcome).toContain(result.decisions[0]!.explanation);
        expect(result.total).toBe(0);
        expect(result.breakdown).toEqual([]);
      }
    },
  );
});
