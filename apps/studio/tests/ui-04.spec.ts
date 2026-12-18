import { test, expect } from "@playwright/test";
import axe from "axe-core";
import {
  createWorkspace,
  createTool,
  pick,
  noBrowserStorage,
  origin,
} from "./live-workspace";

test("real periods, recent tools, refresh, activity and URL navigation", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  await createTool(page, workspace, "Indigo pricing");
  await page.goto(`/workspaces?workspace=${workspace}`);
  await expect(
    page.locator(".db-live-tools").getByText("Indigo pricing", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "../../tmp/ui-review/live-dashboard.png",
    fullPage: true,
  });
  console.log(
    "Dashboard JavaScript encoded bytes",
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => new URL(entry.name).pathname.endsWith(".js"))
        .reduce(
          (sum, entry) =>
            sum +
            (entry instanceof PerformanceResourceTiming
              ? entry.encodedBodySize
              : 0),
          0,
        ),
    ),
  );
  const period = page.waitForResponse((response) =>
    response.url().includes("/overview?days=7"),
  );
  await pick(page, "Reporting period", "Last 7 days");
  expect((await (await period).json()).periodDays).toBe(7);
  await createTool(page, workspace, "Second quote");
  await page.getByLabel("Refresh workspace").click();
  await expect(
    page.locator(".db-live-tools").getByText("Second quote", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Analytics", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page.getByText(/2 total/)).toBeVisible();
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Analytics");
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Find a page or tool" })
    .fill("Activity");
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("Activity");
  await expect(
    page.getByText('Created widget "Indigo pricing" (template)', {
      exact: true,
    }),
  ).toBeVisible();
  await noBrowserStorage(page);
});
test("mobile RTL empty workspace and actual plan usage", async ({ page }) => {
  const workspace = await createWorkspace(page);
  await page.setViewportSize({ width: 320, height: 830 });
  await page.goto(`/workspaces?workspace=${workspace}`);
  await page.getByText("No tools yet", { exact: true }).waitFor();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.screenshot({
    path: "../../tmp/ui-review/live-dashboard-rtl.png",
    fullPage: true,
  });
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
  ).toEqual([]);
  await page.getByLabel("Open navigation").click();
  await page
    .getByRole("link", { name: "Plan & usage", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page.getByText(/Current plan:/)).toBeVisible();
});
test("foreign workspace records fail closed", async ({ page, browser }) => {
  const workspace = await createWorkspace(page);
  await createTool(page, workspace, "Private quote");
  const context = await browser.newContext();
  try {
    const other = await context.newPage();
    await other.request.post(origin + "/auth", {
      headers: { Origin: origin },
      data: {
        action: "login",
        email: "other@example.test",
        password: "Local-only-test-123",
      },
    });
    await other.goto(origin + `/workspaces?workspace=${workspace}`);
    await expect(other.locator("main [role=alert]")).toBeVisible();
    await expect(other.getByText("Private quote", { exact: true })).toHaveCount(
      0,
    );
    expect(
      (
        await other.request.get(
          origin + `/api/workspaces/${workspace}/overview`,
        )
      ).status(),
    ).toBe(404);
  } finally {
    await context.close();
  }
});
