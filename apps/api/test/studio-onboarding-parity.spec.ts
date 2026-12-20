import { describe, expect, it } from "vitest";
import { onboardingConfig } from "../src/discovery/studio-onboarding-config";
import { SYSTEM_TEMPLATES } from "../src/discovery/template-catalogue";
import { evaluateSampleWidget } from "../src/widgets/universal-widget.schema";

const ids = [
  "printing-quote",
  "event-budget",
  "shipping-estimate",
  "product-finder",
  "eligibility-check",
  "product-pricing",
  "solar-estimator",
];
describe("Studio onboarding canonical pricing", () => {
  it("preserves entered rates and thresholds across every Studio template", () => {
    for (const [index, id] of ids.entries()) {
      const template = SYSTEM_TEMPLATES.find((template) => template.id === id)!;
      expect(template).toBeTruthy();
      const config = onboardingConfig(
        id,
        template.defaultConfig,
        {
          studio: {
            version: 1,
            template: index,
            solarPricing: "bill-and-backup",
            rate: index === 4 ? "3" : "2.50",
            fee: "1.25",
            color: "#6143d9",
          },
        },
        "PKR",
        "Quote",
      );
      const evaluated = evaluateSampleWidget(
        { ...config, onboardingAnswers: { studio: {} } },
        index === 6
          ? { monthlyBill: 35000, backupRequired: true }
          : { [config.fields[0]!.id]: 100 },
      );
      expect(config.fields.map((f) => f.id)).toEqual(
        [
          "quantity",
          "guests",
          "weightKg",
          "budget",
          "items",
          "quantity",
          "monthlyBill,backupRequired",
        ][index]!.split(","),
      );
      if (index === 1) expect(config.fields[0]!.min).toBe(10);
      if (index === 6) expect(evaluated.total).toBe(11.25);
      else if (index === 3)
        expect(evaluated.decisions.map((d) => d.label)).toContain(
          "Premium option",
        );
      else if (index === 4)
        expect(evaluated.decisions.map((d) => d.label)).toContain("Eligible");
      else expect(evaluated.total).toBe(251.25);
      expect(evaluated.currency).toBe("PKR");
    }
  });
  it("preserves the print quote and keeps private setup outside customer pricing", () => {
    const base = SYSTEM_TEMPLATES.find(
      (t) => t.id === "printing-quote",
    )!.defaultConfig;
    const answers = {
      studio: {
        version: 1,
        template: 0,
        rate: "0.20",
        fee: "10",
        color: "#6143d9",
      },
    };
    const guided = onboardingConfig(
      "printing-quote",
      base,
      answers,
      "USD",
      "Flyers",
    );
    for (const quantity of [0, 1.5, 5001])
      expect(
        evaluateSampleWidget(guided, { quantity }).validationErrors.length,
      ).toBeGreaterThan(0);
    const edited = onboardingConfig(
      "printing-quote",
      base,
      { studio: { ...answers.studio, rate: "0.24" } },
      "USD",
      "Flyers",
    );
    expect(evaluateSampleWidget(edited, { quantity: 100 }).total).toBe(34);
    for (const quantity of [1, 100, 250, 5000]) {
      const result = evaluateSampleWidget(guided, { quantity });
      expect(result.total).toBe(evaluateSampleWidget(base, { quantity }).total);
      expect(result.total).toBe(10 + quantity * 0.2);
    }
    expect(() =>
      onboardingConfig(
        "printing-quote",
        base,
        { studio: { ...answers.studio, templateId: "event-budget" } },
        "USD",
        "Flyers",
      ),
    ).toThrow();
    expect(() =>
      onboardingConfig(
        "solar-estimator",
        base,
        { studio: { ...answers.studio, template: 6 } },
        "USD",
        "Solar",
      ),
    ).toThrow();
  });
  it("rejects malformed prices and mismatched templates instead of defaulting", () => {
    expect(() =>
      onboardingConfig(
        "printing-quote",
        {},
        {
          studio: {
            version: 1,
            template: 0,
            rate: "-2",
            fee: "0",
            color: "#6143d9",
          },
        },
        "USD",
        "Quote",
      ),
    ).toThrow();
    expect(() =>
      evaluateSampleWidget(
        { pricing: { unitRate: "invalid" } },
        { quantity: 100 },
      ),
    ).toThrow("review");
  });
});
