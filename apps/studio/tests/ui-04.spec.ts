import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { empty, objectives } from "../src/app/onboarding/discovery";
const workspace = "aaaaaaaa-1111-1111-1111-111111111111";
const other = "bbbbbbbb-1111-1111-1111-111111111111";
const path = "/workspaces?workspace=" + workspace;
const now = new Date().toISOString();
const day = now.slice(0, 10);
const row = {
  id: other,
  workspaceId: workspace,
  status: "completed",
  updatedAt: now,
  answers: {
    studio: {
      ...empty,
      goal: objectives[0][0],
      answer: "Yes",
      timezone: "UTC",
      step: 6,
      name: "Indigo pricing",
      business: "Indigo",
      template: 0,
      rate: "2",
      fee: "0",
      industry: "printing",
    },
  },
};
async function open(page: Page, items: unknown[]) {
  await page.route("**/api/workspaces/**", (r) =>
    r.fulfill({
      json: r.request().url().endsWith("/profile")
        ? { legalName: "Indigo" }
        : { items },
    }),
  );
  await page.goto(path);
}
test("periods, drill down, simulation, and session read state", async ({
  page,
}) => {
  await open(page, [
    row,
    {
      ...row,
      id: workspace,
      updatedAt: new Date(Date.now() - 12 * 86400000).toISOString(),
      status: "in_progress",
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    },
  ]);
  const card = page.getByRole("button", { name: /Setups updated/ });
  await expect(page.getByText(/Recommended for you/)).toContainText(
    "Printing quote",
  );
  await expect(card).toContainText("2");
  const range = page.getByRole("combobox", { name: "Reporting period" });
  await range.click();
  await page.getByRole("option", { name: "Last 7 days" }).click();
  await expect(card).toContainText("1");
  await range.click();
  await page.getByRole("option", { name: "Custom range" }).click();
  await page.getByLabel("Start date").fill(day);
  await page.getByLabel("End date").fill("2020-01-01");
  await expect(page.locator("main [role=alert]")).toBeVisible();
  await page.getByLabel("End date").fill(day);
  await page.locator(".db-bars button").click();
  await page.locator(".db-chart .db-feed button").click();
  await expect(page.locator("output")).toHaveText("$200.00");
  await page.keyboard.press("Escape");
  await page.getByLabel("Notifications, 2 unread").click();
  await page.getByText("Mark all as read").click();
  await page.reload();
  await expect(page.getByLabel("Notifications, 0 unread")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Find a page or tool" })
    .fill("Activity");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("Activity");
  await page.getByLabel("Search by name").fill("none");
  await expect(page.getByText("No matching results.")).toBeVisible();
});
test("mobile RTL empty account and navigation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 830 });
  await open(page, []);
  await page.getByText(/No drafts yet/).waitFor();
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
  ).toEqual([]);
  await page.getByLabel("Open navigation").click();
  await page.getByText("Plan & usage").filter({ visible: true }).click();
  await expect(page.getByText(/billing limits/)).toBeVisible();
});
test("foreign workspace records fail closed", async ({ page }) => {
  await open(page, [{ ...row, workspaceId: other }]);
  await expect(page.locator("main [role=alert]")).toBeVisible();
  await expect(page.getByText("Indigo pricing")).toHaveCount(0);
});
