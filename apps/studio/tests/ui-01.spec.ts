import { expect, test } from "@playwright/test";
import axe from "axe-core";
import { createWorkspace, createTool } from "./live-workspace";
declare global {
  interface Window {
    axe: typeof axe;
  }
}
test("library interactions and boundaries", async ({ page }) => {
  await page.goto("/ui-kit");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save").click();
  await expect(page.locator(".bk-toast")).toContainText("Sample saved");
  await button("Dismiss").click();
  await page.getByLabel("Quantity").fill("0");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "whole number",
  );
  await page.getByLabel("Quantity").fill("3");
  await page.getByLabel("Start date").fill("2026-04-01");
  await page.getByLabel("End date").fill("2026-03-31");
  await expect(button("Apply dates")).toBeDisabled();
  await page.getByLabel("End date").fill("2026-04-01");
  await button("Apply dates").click();
  await expect(page.locator(".bk-toast")).toContainText("2026-04-01");
  await button("Dismiss").click();
  const picker = page.getByLabel("Choose document");
  await picker.setInputFiles({
    name: "test.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("test"),
  });
  await expect(page.locator("main").getByRole("alert")).toContainText("CSV");
  await picker.setInputFiles({
    name: "rates.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("a,b"),
  });
  await expect(page.getByText("3 bytes selected")).toBeVisible();
  await button("Remove file").click();
  await button("Next page").click();
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await button("Next page").click();
  await expect(page.getByText("Page 3 of 3")).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Solar system estimator", exact: true }),
  ).toBeVisible();
  await expect(button("Next page")).toBeDisabled();
  await button("Previous page").click();
  await button("Previous page").click();
  const state = page.getByRole("combobox", { name: "Display" });
  await state.click();
  await page.getByRole("option", { name: "Error" }).click();
  await button("Retry").click();
  await expect(page.getByText("Workspace ready.")).toBeVisible();
  await state.click();
  await page.getByRole("option", { name: "Loading" }).click();
  await expect(page.locator(".bk-loading")).toBeVisible();
});
test("mobile navigation, filters and command palette", async ({ page }) => {
  const workspace = await createWorkspace(page);
  await createTool(page, workspace, "Print quote");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/workspaces?workspace=" + workspace);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("link", { name: "My tools", exact: true })
    .filter({ visible: true })
    .click();
  await page.getByLabel("Search saved tools").fill("absent");
  await expect(page.getByText("No saved tools match this view.")).toBeVisible();
  await page.getByLabel("Search saved tools").fill("");
  await page
    .getByRole("button", { name: "Test Print quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Calculate on server", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$30.00");
  await page.goto("/workspaces?workspace=" + workspace);
  await page
    .getByRole("heading", { name: "Performance", exact: true })
    .waitFor();
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Find a page or tool" });
  await box.fill("Print quote");
  await box.press("Enter");
  await expect(page).toHaveURL(/workspaces\/builder.*tool=/);
});
test("draft review and destructive action cancellation", async ({ page }) => {
  const workspace = await createWorkspace(page);
  await createTool(page, workspace, "Printing quote");
  await page.goto("/workspaces/tools?workspace=" + workspace);
  await page
    .getByRole("button", { name: "Test Printing quote", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete tool", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Printing quote", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Printing quote", exact: true }),
  ).toHaveCount(0);
});
for (const path of ["/", "/ui-kit", "/sign-in", "/onboarding"]) {
  test("accessibility and viewport " + path, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await page.addScriptTag({ content: axe.source });
    const problems = await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target),
      ]),
    );
    expect.soft(problems).toEqual([]);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (path === "/ui-kit" && width === 1440)
        await page.screenshot({
          path: "../../tmp/ui-review/library.png",
          fullPage: true,
        });
    }
  });
}
test("RTL layout, portal direction and keyboard", async ({ page }) => {
  const workspace = await createWorkspace(page);
  await page.setViewportSize({ width: 360, height: 840 });
  await page.goto("/workspaces?workspace=" + workspace);
  await page
    .getByRole("heading", { name: "Performance", exact: true })
    .waitFor();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  const period = page.getByRole("combobox", { name: "Reporting period" });
  await period.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(period).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
