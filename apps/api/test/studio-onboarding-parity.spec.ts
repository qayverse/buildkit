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
        { quantity: 100 },
      );
      if (index === 3)
        expect(evaluated.decisions.map((d) => d.label)).toContain(
          "Premium option",
        );
      else if (index === 4)
        expect(evaluated.decisions.map((d) => d.label)).toContain("Eligible");
      else expect(evaluated.total).toBe(251.25);
      expect(evaluated.currency).toBe("PKR");
    }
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
