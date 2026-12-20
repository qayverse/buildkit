import { it, expect } from "vitest";
import { businessStarters } from "../src/discovery/business-starters";
import { listSystemTemplates } from "../src/discovery/template-catalogue";
import {
  evaluateSampleWidget,
  UniversalWidgetConfigSchema,
} from "../src/widgets/universal-widget.schema";
import { evaluateWithAddons } from "../src/runtime/evaluate-with-addons";
import { releaseHold } from "../src/common/release-check";
const expected: Record<string, string | number> = {
  "copy-shop": 30,
  "box-order": "Order 250",
  "label-stock": "Coated",
  "hall-lighting": 650000,
  "venue-finder": "Hall B",
  "booking-notice": "Allow ten",
  "solar-installation": 750000,
  "panel-cleaning": 109,
  "service-routing": "Accounts",
  "survey-ready": "Bring",
  "parcel-express": 28,
  "freight-quote": 340,
  "delivery-choice": "Express",
  "return-check": "Request collection",
  "bulk-packing": 2000,
  "model-finder": "Compact",
  "wholesale-order": "Order at least 10",
  "cleaning-hours": 169,
  "website-package": "Store",
  consultation: "Specialist",
  workshop: 270,
  rental: 250,
  membership: "Unlimited",
  "custom-order": "Send dimensions",
};
it("lists each business case once", () => {
  const ids = listSystemTemplates().map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(businessStarters).toHaveLength(24);
});
it.each(businessStarters)(
  "$id agrees in preview and public evaluation",
  (t) => {
    const c = UniversalWidgetConfigSchema.parse(t.defaultConfig);
    expect(releaseHold(t.id, c)).toBe("");
    const inputs = Object.fromEntries(
      c.fields.map((f) => [f.id, f.defaultValue]),
    );
    const preview = evaluateSampleWidget(c, inputs);
    const live = evaluateWithAddons({
      config: c,
      inputs,
      acceptedAddonIds: [],
      declinedAddonIds: [],
    });
    expect(live.validationErrors).toEqual([]);
    expect(preview.total).toBe(live.total);
    const target = expected[t.id];
    if (typeof target === "number") expect(live.total).toBe(target);
    else {
      expect(live.outcome).toContain(target);
      expect(preview.decisions).toEqual(live.decisions);
    }
    const flags = c.fields.filter((f) => f.type === "boolean");
    for (let mask = 0; mask < 2 ** flags.length; mask++) {
      const values = { ...inputs };
      flags.forEach((f, i) => (values[f.id] = Boolean(mask & (1 << i))));
      const result = evaluateWithAddons({
        config: c,
        inputs: values,
        acceptedAddonIds: [],
        declinedAddonIds: [],
      });
      expect(result.validationErrors).toEqual([]);
      if (c.decisionRules?.length) expect(result.decisions).toHaveLength(1);
    }
  },
);
it.each([
  ["box-order", { quantity: 251, custom: true }, "275"],
  ["booking-notice", { days: 7, custom: true }, "3 more"],
  ["wholesale-order", { quantity: 8, repeat: true }, "Add 2"],
  [
    "model-finder",
    { budget: 110, outdoor: true, compact: true },
    "No matching",
  ],
] as const)("explains %s boundaries", (id, inputs, expected) => {
  const config = businessStarters.find((t) => t.id === id)!.defaultConfig;
  const result = evaluateSampleWidget(config, inputs);
  expect(JSON.stringify(result.decisions)).toContain(expected);
});
