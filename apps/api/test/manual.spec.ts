import { describe, it, expect } from "vitest";
import {
  UniversalWidgetConfigSchema,
  evaluateSampleWidget,
} from "../src/widgets/universal-widget.schema";
import { evaluateWithAddons } from "../src/runtime/evaluate-with-addons";
const guests = {
  id: "q1",
  label: "Guests",
  type: "number",
  required: true,
  min: 150,
  max: 800,
  step: 1,
};
const menu = {
  id: "q2",
  type: "radio",
  label: "Menu",
  required: true,
  chargeBy: "q1",
  options: [{ label: "Gold", value: "o1", priceDelta: 2650 }],
};
const extras = {
  id: "q3",
  type: "multi_select",
  label: "Extras",
  options: [
    { label: "Decor", value: "o2", priceDelta: 75000 },
    { label: "Sound", value: "o3", priceDelta: 25000 },
    { label: "Valet", value: "o4", priceDelta: 20000 },
  ],
};
const date = {
  id: "q4",
  type: "text",
  calendar: true,
  label: "Event date",
  required: true,
};
const venue = {
  manual: { feeLabel: "Hall hire" },
  currency: "PKR",
  fields: [date, guests, menu, extras],
  pricing: { baseFee: 150000 },
};
const values = { q1: 300, q2: "o1", q3: ["o2", "o3", "o4"], q4: "2099-02-01" };
describe("manual builder", () => {
  it("quotes a venue without a template and keeps private and public totals equal", () => {
    const config = UniversalWidgetConfigSchema.parse(venue);
    const result = evaluateSampleWidget(config, values);
    expect(result.total).toBe(1065000);
    expect(result.breakdown.map((x) => x.label)).toEqual([
      "Hall hire",
      "Gold × 300",
      "Decor",
      "Sound",
      "Valet",
    ]);
    expect(
      evaluateWithAddons({
        config,
        inputs: values,
        acceptedAddonIds: [],
        declinedAddonIds: [],
      }),
    ).toEqual(result);
    expect(
      evaluateSampleWidget(config, { ...values, q1: 150, q3: [] }).total,
    ).toBe(547500);
    expect(
      evaluateSampleWidget(config, { ...values, q1: 800, q3: [] }).total,
    ).toBe(2270000);
  });
  it.each([
    { q1: 149 },
    { q1: 801 },
    { q1: NaN },
    { q1: 151.5 },
    { q1: "300" },
    { q1: undefined },
    { q2: ["o1"] },
    { q2: "made-up" },
    { q3: ["o2", "o2"] },
    { q3: "o3" },
    { q3: ["o9"] },
    { q4: "2000-01-01" },
    { q4: "2099-02-29" },
  ])("blocks invalid replies %o", (patch) => {
    const res = evaluateSampleWidget(venue, { ...values, ...patch });
    expect(res.validationErrors.length).toBeGreaterThan(0);
    expect(res.total).toBe(0);
  });
  it.each([
    [],
    [guests, guests],
    [menu],
    [{ ...guests, required: false }, menu],
    [guests, { ...menu, options: [] }],
    [guests, { ...menu, options: [...menu.options, ...menu.options] }],
    [{ ...guests, min: 801 }],
    [{ ...guests, rate: -1 }],
    [{ ...guests, chargeBy: "q1" }],
    [{ ...guests, id: "__proto__" }],
  ])("rejects invalid configurations %#", (...fields) => {
    expect(
      UniversalWidgetConfigSchema.safeParse({ ...venue, fields }).success,
    ).toBe(false);
  });
  it("adds decimal area charges, optional numbers and a fixed fee", () => {
    const config = {
      ...venue,
      fields: [
        {
          ...guests,
          label: "Width",
          step: 0.01,
          min: 0,
          max: 100,
          rate: 2.5,
          chargeBy: "q5",
        },
        { ...guests, label: "Length", id: "q5", min: 1, max: 100 },
        {
          ...guests,
          label: "Extras",
          id: "q6",
          rate: 5,
          min: 0,
          required: false,
        },
      ],
      pricing: { baseFee: 10 },
    };
    expect(evaluateSampleWidget(config, { q1: 1.25, q5: 3 }).total).toBe(19.38);
    expect(
      evaluateSampleWidget(config, { q1: 1.255, q5: 3 }).validationErrors
        .length,
    ).toBe(1);
  });
  it.each(["recommendation", "eligibility"])(
    "selects a single %s at the exact cutoff",
    (kind) => {
      const config = {
        manual: {
          feeLabel: "Base fee",
          decision: {
            field: "q1",
            minimum: 300,
            above: { label: "Large", explanation: "At least 300" },
            below: { label: "Small", explanation: "Under 300" },
          },
        },
        fields: [guests],
        results: { kind },
      };
      for (const n of [299, 300, 301])
        expect(
          evaluateSampleWidget(config, { q1: n }).decisions[0]?.label,
        ).toBe(n < 300 ? "Small" : "Large");
      const tiers = [
        {
          minimum: 400,
          label: "Mid",
          explanation: "400 to 499",
          eligible: true,
        },
        {
          minimum: 500,
          label: "Review",
          explanation: "At capacity",
          eligible: false,
        },
      ];
      const advanced = {
        ...config,
        manual: {
          ...config.manual,
          decision: { ...config.manual.decision, tiers },
        },
      };
      for (const n of [399, 400, 499, 500]) {
        const result = evaluateSampleWidget(advanced, { q1: n }).decisions;
        expect(result).toHaveLength(1);
        expect(result[0]?.label).toBe(
          n < 400 ? "Large" : n < 500 ? "Mid" : "Review",
        );
        if (kind === "eligibility" && n === 500)
          expect(result[0]?.outcomeType).toBe("ineligible");
      }
      expect(
        UniversalWidgetConfigSchema.safeParse({
          ...advanced,
          manual: {
            ...advanced.manual,
            decision: {
              ...advanced.manual.decision,
              tiers: [...tiers].reverse(),
            },
          },
        }).success,
      ).toBe(false);
      expect(evaluateSampleWidget(config, {}).decisions).toEqual([]);
    },
  );
});
