import { test, expect } from "@playwright/test";
import {
  createWorkspace,
  createTool,
  pick,
  noBrowserStorage,
} from "./live-workspace";

test("template search, persisted favorites, server simulation and customization", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  await page.goto(`/library?workspace=${workspace}`);
  await page.getByLabel("Search templates").fill("Printing");
  await page
    .getByRole("button", { name: "Favorite Printing quote", exact: true })
    .click();
  await page.reload();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page
    .getByRole("button", { name: "View Printing quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test template", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$30.00");
  await page
    .getByRole("button", { name: "Use Printing quote", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Printing quote", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Edit tool", exact: true }).click();
  await expect(page).toHaveURL(/workspaces\/builder.*tool=/);
  await expect(
    page.getByRole("heading", { name: "Printing quote", exact: true }),
  ).toBeVisible();
  await noBrowserStorage(page);
});

test("edit, duplicate, selection across pages, bulk archive, restore and confirmed deletion", async ({
  page,
}) => {
  test.setTimeout(60000);
  const workspace = await createWorkspace(page);
  for (let index = 0; index < 6; index++)
    await createTool(
      page,
      workspace,
      `Estimate ${String(index).padStart(2, "0")}`,
    );
  await page.goto(`/tools?workspace=${workspace}`);
  await pick(page, "Sort tools", "Name A–Z");
  await page.getByLabel("Select Estimate 00", { exact: true }).check();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Select Estimate 05", { exact: true }).check();
  await page
    .getByRole("button", { name: "Archive selected tools", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("2 archived");
  await pick(page, "Tool status", "Archived");
  await expect(page.locator("article")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Test Estimate 05", exact: true })
    .click();
  await page.getByRole("button", { name: "Restore tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm restore", exact: true })
    .click();
  await expect(page.locator("article")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Test Estimate 00", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete tool", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: "Delete tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await expect(page.locator("article")).toHaveCount(0);
  await pick(page, "Tool status", "All");
  await page.getByLabel("Search saved tools").fill("Estimate 05");
  await page
    .getByRole("button", { name: "Test Estimate 05", exact: true })
    .click();
  await page.getByLabel("Tool name", { exact: true }).fill("Custom estimate");
  await page
    .getByRole("button", { name: "Save tool name", exact: true })
    .click();
  await page.getByLabel("Search saved tools").fill("Custom estimate");
  await page
    .getByRole("button", { name: "Test Custom estimate", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Duplicate tool", exact: true })
    .click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.reload();
  await page.getByLabel("Search saved tools").fill("Custom estimate");
  await expect(page.locator("article")).toHaveCount(2);
  await noBrowserStorage(page);
});
