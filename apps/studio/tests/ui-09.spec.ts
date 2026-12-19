import { test, expect } from "@playwright/test";
import axe from "axe-core";
import {
  createWorkspace,
  createTool,
  publishTool,
  origin,
  noBrowserStorage,
} from "./live-workspace";

test("immutable review snapshot, changed draft and unavailable service", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  await page.goto(`/publishing?workspace=${workspace}&tool=${tool.id}`);
  await expect(
    page.getByRole("button", { name: "Publish approved version", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", {
      name: "I have reviewed the inputs, prices and expected results",
    })
    .check();
  await page
    .getByRole("button", { name: "Approve this version", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "approved by your signed-in account",
  );
  const path = `/api/workspaces/${workspace}/widgets/${tool.id}`;
  const latest = await (await page.request.get(path)).json();
  expect(
    (
      await page.request.patch(path + "/draft", {
        headers: { Origin: origin, "If-Match": `"${latest.revision}"` },
        data: { ...latest.config, currency: "EUR" },
      })
    ).status(),
  ).toBe(200);
  const saved = await (await page.request.get(path)).json();
  expect(saved.versions[0].config.currency).toBe("USD");
  await page.reload();
  await page.getByText("Review configuration", { exact: true }).click();
  await expect(page.locator("pre")).toContainText('"currency": "USD"');
  await page.route("**/widgets/*/publish", (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page
    .getByRole("button", { name: "Publish approved version", exact: true })
    .click();
  await expect(page.locator("main [role=alert]")).toBeVisible();
  expect((await (await page.request.get(path)).json()).status).toBe("draft");
});
test("real distribution, private review revocation and public unpublish", async ({
  page,
  browser,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  const url = await publishTool(page, workspace, tool.id);
  await expect(
    page.getByRole("textbox", { name: "Iframe code", exact: true }),
  ).toHaveValue(new RegExp(tool.slug));
  await page
    .getByRole("button", { name: "Create private review link", exact: true })
    .click();
  const preview = await page
    .getByRole("link", { name: "Open private review", exact: true })
    .getAttribute("href");
  const context = await browser.newContext();
  try {
    const customer = await context.newPage();
    expect((await customer.goto(String(preview)))?.status()).toBe(200);
    await page
      .getByRole("button", { name: "Revoke review link", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "Open private review", exact: true }),
    ).toHaveCount(0);
    expect((await customer.goto(String(preview)))?.status()).not.toBe(200);
    expect((await customer.goto(url))?.status()).toBe(200);
    await page
      .getByRole("button", { name: "Unpublish tool", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Keep published", exact: true })
      .click();
    expect((await customer.goto(url))?.status()).toBe(200);
    await page
      .getByRole("button", { name: "Unpublish tool", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm unpublish", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Public access stopped",
    );
    expect((await customer.goto(url))?.status()).toBe(404);
  } finally {
    await context.close();
  }
  await noBrowserStorage(page);
});
test("publishing page supports narrow RTL and accessible controls", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto(`/publishing?workspace=${workspace}&tool=${tool.id}`);
  await page
    .getByRole("heading", { name: "Regression quote", exact: true })
    .waitFor();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    ),
  ).toEqual([]);
});
