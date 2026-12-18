import { test, expect } from "@playwright/test";
import { defaults, initial, storageKey } from "../src/app/model";
test("template search, favorites, simulation and customization", async ({
  page,
}) => {
  await page.goto("/library");
  await page.getByLabel("Search templates").fill("Solar");
  await page.getByLabel("Favorite Solar system estimator").click();
  await page.reload();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("View template").click();
  await expect(page.locator("output")).toContainText("1,000");
  await page.getByText("Customize template").click();
  await expect(page).toHaveURL(/\/create$/);
});
test("edit, duplicate, bulk archive, restore and confirm deletion", async ({
  page,
}) => {
  await page.goto("/tools");
  await page.evaluate(
    ({ key, data }) => localStorage.setItem(key, JSON.stringify(data)),
    {
      key: storageKey,
      data: {
        ...defaults,
        tools: Array.from({ length: 10 }, (_, i) => ({
          ...initial,
          id: String(i),
          name: "Estimate " + i,
          live: false,
          views: 0,
          leads: 0,
        })),
      },
    },
  );
  await page.reload();
  await page.getByLabel("Select Estimate 0", { exact: true }).check();
  await page.getByText("Next", { exact: true }).click();
  await page.getByLabel("Select Estimate 9").check();
  await page.getByText("Archive", { exact: true }).click();
  await page.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Archived" }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByLabel("Select Estimate 9").check();
  await page.getByText("Restore", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByLabel("Select Estimate 0").check();
  await page.getByText("Delete", { exact: true }).click();
  await page.getByText("Cancel", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByText("Delete", { exact: true }).click();
  await page.getByText("Confirm delete").click();
  await expect(page.locator("article")).toHaveCount(0);
  await page.goto("/tools/detail?id=9");
  await page.getByLabel("Tool name").fill("Custom estimate");
  await page.getByText("Save changes").click();
  await expect(page.locator("h1")).toHaveText("Custom estimate");
  await expect(page.getByText(/Estimate 9 · Rate/)).toBeVisible();
  await page.getByText("Duplicate tool").click();
  await page.getByLabel("Search tools").fill("Custom estimate");
  await expect(page.locator("article")).toHaveCount(2);
});
