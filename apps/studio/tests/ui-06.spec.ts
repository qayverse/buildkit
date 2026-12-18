import { test, expect } from "@playwright/test";
import { initial, defaults, storageKey } from "../src/app/model";
test("build, reorder, undo, recover and simulate without changing the draft", async ({
  page,
}) => {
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
            name: "Parcel",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/tools/detail?id=one");
  await page.getByText("Visual builder").click();
  await page.getByText("+ Short text", { exact: true }).click();
  await page.getByLabel("Field label").fill("City");
  await page.getByLabel("Move City up").click();
  await expect(page.locator(".vb-row").first()).toContainText("City");
  await page.getByLabel("Undo", { exact: true }).click();
  await expect(page.locator(".vb-row").first()).toContainText("Quantity");
  await page.getByLabel("Redo", { exact: true }).click();
  await page.getByText("Add step", { exact: true }).click();
  await page.getByText("+ Choice", { exact: true }).click();
  await page.getByLabel("Result heading").fill("Estimate");
  await page.reload();
  await page.getByText("Test as customer").click();
  const before = await page.evaluate(
    (k) => localStorage.getItem(k),
    storageKey,
  );
  await page.getByLabel("City").fill("Karachi");
  await page.getByLabel("Quantity").fill("10");
  await page.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("combobox", { name: "Choice", exact: true })
    .selectOption("Standard");
  await page.getByText("Calculate", { exact: true }).click();
  await expect(page.locator("output")).toHaveText("$12.00");
  expect(await page.evaluate((k) => localStorage.getItem(k), storageKey)).toBe(
    before,
  );
});
test("missing tool and stale tab recover safely", async ({ page, context }) => {
  await page.goto("/builder?id=x");
  await expect(page.getByText("Builder unavailable")).toBeVisible();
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
            name: "Parcel",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/builder?id=one");
  const other = await context.newPage();
  await other.goto("/builder?id=one");
  await other.getByLabel("Form title").waitFor();
  await page.getByLabel("Form title").fill("New form");
  await expect(other.getByText("Workspace unavailable")).toBeVisible();
  await other.reload();
  await expect(other.getByLabel("Form title")).toHaveValue("New form");
});
