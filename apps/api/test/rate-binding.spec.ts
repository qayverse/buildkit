import { readFileSync } from "node:fs";
import { parseCsvRateCard } from "../src/authoring/document-parser";
import { findSystemTemplate } from "../src/discovery/template-catalogue";
import { describe, expect, it } from "vitest";
import { bindReviewedRates } from "../src/authoring/rate-binding";
import {
  UniversalWidgetConfigSchema,
  evaluateSampleWidget,
} from "../src/widgets/universal-widget.schema";
import type { RateItemDto } from "../src/common/contracts";

const rate = (label: string, amount: number, id = label): RateItemDto => ({
  id,
  label,
  unit: "unit",
  rate: amount,
  confidence: "high",
});
const perUnit = UniversalWidgetConfigSchema.parse({
  fields: [
    { id: "guests", label: "Guests", type: "number", defaultValue: 100 },
  ],
  pricing: {
    mode: "per_unit",
    unitFieldId: "guests",
    unitRate: 20,
    baseFee: 50,
  },
});
describe("explicit reviewed rate binding", () => {
  it("copies a confirmed menu rate without changing the saved sample", () => {
    const config = {
      ...findSystemTemplate("wedding-marquee")!.defaultConfig,
      currency: "PKR",
    };
    const csv = readFileSync("../studio/public/noor-marquee-rates.csv", "utf8");
    const parsed = parseCsvRateCard(
      csv.replace("Gold,guest,2650", "Gold,guest,2700"),
    );
    expect(parsed.rates).toHaveLength(8);
    const next = bindReviewedRates(config, parsed.rates);
    const inputs = {
      guests: 300,
      menu: "Gold",
      extras: [],
      event: "Walima",
      slot: "Day",
      date: "2099-02-14",
    };
    expect(evaluateSampleWidget(next, inputs).total).toBe(960000);
    expect(evaluateSampleWidget(config, inputs).total).toBe(945000);
    expect(() => bindReviewedRates(config, [rate("unknown", 2700)])).toThrow();
  });
  it("updates the calculated per-unit total while preserving the base fee and source config", () => {
    const next = bindReviewedRates(perUnit, [rate("Guest", 30)]);
    expect(evaluateSampleWidget(next, { guests: 2 }).total).toBe(110);
    expect(perUnit.pricing.unitRate).toBe(20);
  });
  it("supports onboarding metadata without placing it in a publishable configuration", () => {
    const next = bindReviewedRates(
      {
        ...perUnit,
        onboardingAnswers: { business: "Private business notes" },
        whatsappNumber: "+100000000",
      },
      [rate("Guest", 30)],
    );
    expect(next.pricing.unitRate).toBe(30);
    expect(next).not.toHaveProperty("onboardingAnswers");
    expect(next).not.toHaveProperty("whatsappNumber");
  });
  it("binds Gold Menu 2650 to the matching package option and actual calculation", () => {
    const config = UniversalWidgetConfigSchema.parse({
      pricing: { mode: "package" },
      fields: [
        {
          id: "menu",
          label: "Menu",
          type: "select",
          options: [
            { value: "gold-menu", label: "Gold Menu", priceDelta: 2000 },
            { value: "silver", label: "Silver Menu", priceDelta: 1200 },
          ],
        },
      ],
    });
    const next = bindReviewedRates(config, [rate("Gold Menu", 2650, "gold")]);
    expect(evaluateSampleWidget(next, { menu: "gold-menu" }).total).toBe(2650);
    expect(evaluateSampleWidget(next, { menu: "silver" }).total).toBe(1200);
  });
  it("rejects ambiguous labels and partial multi-rate mappings", () => {
    const config = UniversalWidgetConfigSchema.parse({
      pricing: { mode: "package" },
      fields: [
        {
          id: "menu",
          label: "Menu",
          type: "select",
          options: [{ value: "gold", label: "Gold", priceDelta: 10 }],
        },
      ],
    });
    expect(() =>
      bindReviewedRates(config, [
        rate("Gold", 30, "a"),
        rate(" gold ", 40, "b"),
      ]),
    ).toThrow();
    expect(() =>
      bindReviewedRates(config, [rate("Gold", 30), rate("Missing", 40)]),
    ).toThrow();
  });
  it("rejects formulas, quantity restrictions and a missing numeric quantity", () => {
    expect(() =>
      bindReviewedRates(
        {
          ...perUnit,
          pricing: {
            ...perUnit.pricing,
            mode: "formula",
            formula: "guests * 20",
          },
        },
        [rate("Guest", 30)],
      ),
    ).toThrow();
    expect(() =>
      bindReviewedRates(perUnit, [{ ...rate("Guest", 30), minQty: 10 }]),
    ).toThrow();
    expect(() =>
      bindReviewedRates({ ...perUnit, fields: [] }, [rate("Guest", 30)]),
    ).toThrow();
  });
});
