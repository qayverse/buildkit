import { test, expect } from "@playwright/test";
import { initial, defaults, storageKey } from "../src/app/model";
import { initialDocument, newField } from "../src/app/builder/document";
import { evaluate, validate, type Rules } from "../src/app/rules/engine";
test("decimal rounding, bounds, decisions, prices and cyclic visibility", () => {
  const d = initialDocument("Quote");
  d.fields.push(
    { ...newField("Short text", 1), id: "a" },
    { ...newField("Short text", 1), id: "b" },
  );
  const r: Rules = {
    version: 1,
    quantity: "quantity",
    rate: "0.10",
    fee: "0.20",
    minimum: "0",
    maximum: "999999",
    prices: [],
    visibility: [],
  };
  expect(evaluate(r, d, { quantity: "3" })).toBe("USD 0.50");
  expect(
    evaluate(
      {
        ...r,
        prices: [
          {
            when: { field: "a", equals: "Gold" },
            and: { field: "b", equals: "Large" },
            rate: "3",
            fee: "1",
          },
        ],
      },
      d,
      { quantity: "2", a: "Gold", b: "Large" },
    ),
  ).toBe("USD 7.00");
  expect(
    evaluate(
      {
        ...r,
        prices: [
          {
            when: { field: "a", equals: "Gold" },
            and: { field: "b", equals: "Large" },
            rate: "3",
            fee: "1",
          },
        ],
      },
      d,
      { quantity: "2", a: "Gold", b: "Small" },
    ),
  ).toBe("USD 0.40");
  expect(
    evaluate({ ...r, rate: "0.01", fee: "0" }, d, { quantity: "0.50" }),
  ).toBe("USD 0.01");
  expect(evaluate(r, d, { quantity: "-1" })).toBe("Enter a valid quantity.");
  expect(validate({ ...r, minimum: "2", maximum: "1" }, d)).toContain(
    "Minimum",
  );
  expect(
    evaluate(
      {
        ...r,
        prices: [{ when: { field: "a", equals: "Gold" }, rate: "2", fee: "1" }],
      },
      d,
      { quantity: "3", a: "Gold" },
    ),
  ).toBe("USD 7.00");
  expect(
    evaluate(
      {
        ...r,
        decision: {
          when: { field: "a", equals: "Gold" },
          yes: "Approved",
          no: "Review",
        },
      },
      d,
      { quantity: "3", a: "Gold" },
    ),
  ).toBe("Approved");
  expect(
    validate(
      {
        ...r,
        visibility: [
          { target: "a", when: { field: "b", equals: "x" } },
          { target: "b", when: { field: "a", equals: "x" } },
        ],
      },
      d,
    ),
  ).toContain("cycle");
});
test("save pricing, reload and evaluate in builder", async ({ page }) => {
  await page.goto("/tools");
  await page.evaluate(
    ({ key, data }) => localStorage.setItem(key, JSON.stringify(data)),
    {
      key: storageKey,
      data: {
        ...defaults,
        tools: [
          {
            ...initial,
            id: "one",
            name: "Quote",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/rules?id=one");
  await page.getByLabel("Unit rate").fill("1.25");
  await page.getByLabel("Fixed fee").fill("2");
  await page.getByText("Save rules", { exact: true }).click();
  await page.reload();
  await expect(page.getByLabel("Unit rate")).toHaveValue("1.25");
  await page.getByText("Visual builder", { exact: true }).click();
  await page.getByText("Test as customer").click();
  await page.getByLabel("Quantity", { exact: true }).fill("4");
  await page.getByText("Calculate", { exact: true }).click();
  await expect(page.locator("output")).toHaveText("USD 7.00");
});
