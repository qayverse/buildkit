import { test, expect } from "@playwright/test";
import { defaults, initial, storageKey } from "../src/app/model";
import { csv } from "../src/app/leads/data";

test("lead inbox and analytics follow a customer journey", async ({ page }) => {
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
            id: "quote",
            name: "Quote",
            rate: "2",
            fee: "1",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/customer?id=quote&source=campaign");
  await page.getByLabel("Quantity").fill("3");
  await page.getByRole("button", { name: "See result" }).click();
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Email").fill("alex@example.com");
  await page.getByLabel(/I agree/).check();
  await page.getByRole("button", { name: "Submit request" }).click();
  await page.goto("/leads");
  await expect(page.getByRole("button", { name: /Alex/ })).toBeVisible();
  await page.getByRole("button", { name: /Alex/ }).click();
  await page.getByRole("combobox", { name: "Qualification" }).click();
  await page.getByRole("option", { name: "qualified" }).click();
  await page.reload();
  await page.getByRole("button", { name: /Alex/ }).click();
  await expect(
    page.getByRole("combobox", { name: "Qualification" }),
  ).toContainText("qualified");
  await page.goto("/analytics");
  await expect(page.getByText("campaign · 1")).toBeVisible();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
});

test("CSV export neutralizes spreadsheet formulas", () => {
  expect(
    csv([
      {
        id: "1",
        toolId: "quote",
        name: "=cmd",
        email: "alex@example.com",
        result: "7",
        at: "2026-01-01",
        consent: true,
      },
    ]),
  ).toContain('"\'=cmd"');
});
