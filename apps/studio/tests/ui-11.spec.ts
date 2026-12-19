import { test, expect } from "@playwright/test";
import { csv } from "../src/app/leads/data";
import {
  createWorkspace,
  createTool,
  publishTool,
  pick,
  noBrowserStorage,
} from "./live-workspace";
test("lead inbox, follow-up and analytics follow a real customer journey", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  const url = await publishTool(page, workspace, tool.id);
  await page.goto(url);
  await page.getByRole("button", { name: /Calculate estimate/ }).click();
  await page.getByLabel("Your name", { exact: true }).fill("Alex");
  await page
    .getByLabel("Email or phone", { exact: true })
    .fill("alex@example.test");
  await page.locator("#consent").check();
  await page
    .getByRole("button", { name: "Send my request", exact: true })
    .click();
  await expect(page.locator("#receipt-code")).toContainText("Reference:");
  await page.goto(`/leads?workspace=${workspace}`);
  await page.getByRole("button", { name: "Alex", exact: true }).click();
  await pick(page, "Customer status", "qualified");
  await page
    .getByLabel("Follow-up date", { exact: true })
    .fill("2027-01-05T10:30");
  await page
    .getByRole("button", { name: "Save lead changes", exact: true })
    .click();
  await expect(page.locator(".crm-status.qualified")).toBeVisible();
  await page
    .getByLabel("New private note", { exact: true })
    .fill("Call tomorrow");
  await page
    .getByRole("button", { name: "Add private note", exact: true })
    .click();
  await expect(page.getByText("Call tomorrow", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Alex", exact: true }).click();
  await expect(page.getByText("Call tomorrow", { exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export filtered leads", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe("buildkit-leads.csv");
  await page.getByRole("button", { name: "Analytics", exact: true }).click();
  await expect(
    page
      .locator(".crm-metrics article")
      .filter({ hasText: "Submitted" })
      .locator("strong"),
  ).toHaveText("1");
  await noBrowserStorage(page);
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
