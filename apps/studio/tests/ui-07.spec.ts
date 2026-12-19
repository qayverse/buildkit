import { test, expect } from "@playwright/test";
import {
  createWorkspace,
  createTool,
  pick,
  noBrowserStorage,
} from "./live-workspace";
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
test("save pricing, reload and evaluate through the authoritative builder", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  await page.goto(`/rules?workspace=${workspace}&tool=${tool.id}`);
  await pick(page, "Editor section", "Rules");
  await page
    .locator("summary")
    .filter({ hasText: /^pricing$/ })
    .click();
  await page.getByLabel("Unit Rate", { exact: true }).fill("1.25");
  await page.getByLabel("Base Fee", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page.reload();
  await pick(page, "Editor section", "Rules");
  await page
    .locator("summary")
    .filter({ hasText: /^pricing$/ })
    .click();
  await expect(page.getByLabel("Unit Rate", { exact: true })).toHaveValue(
    "1.25",
  );
  await pick(page, "Editor section", "Customer test");
  await page.getByLabel("Quantity (copies)", { exact: true }).fill("4");
  await page
    .getByRole("button", { name: "Run customer test", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$7.00");
  await noBrowserStorage(page);
});
