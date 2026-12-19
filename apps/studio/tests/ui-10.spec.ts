import { test, expect } from "@playwright/test";
import {
  createWorkspace,
  createTool,
  publishTool,
  noBrowserStorage,
  origin,
} from "./live-workspace";
test("customer quote, consent, persisted contact confirmation and duplicate protection", async ({
  page,
  browser,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  const url = await publishTool(page, workspace, tool.id);
  const context = await browser.newContext();
  try {
    const customer = await context.newPage();
    await customer.goto(url);
    await customer.getByLabel("Quantity (copies)", { exact: true }).fill("10");
    await customer.getByRole("button", { name: /Calculate estimate/ }).click();
    await expect(customer.locator("#total")).toHaveText("$12.00");
    await customer
      .getByLabel("Your name", { exact: true })
      .fill("Customer acceptance");
    await customer
      .getByLabel("Email or phone", { exact: true })
      .fill("customer@example.test");
    await customer
      .getByRole("button", { name: "Send my request", exact: true })
      .click();
    expect(
      (
        await (
          await page.request.get(`/api/workspaces/${workspace}/leads`)
        ).json()
      ).items,
    ).toHaveLength(0);
    await customer.locator("#consent").check();
    await customer
      .getByRole("button", { name: "Send my request", exact: true })
      .dblclick();
    await expect(customer.locator("#receipt-code")).toContainText("Reference:");
    const leads = await (
      await page.request.get(`/api/workspaces/${workspace}/leads`)
    ).json();
    expect(leads.items).toHaveLength(1);
    expect(leads.items[0].name).toBe("Customer acceptance");
    await noBrowserStorage(customer);
  } finally {
    await context.close();
  }
});
test("five saved locales, RTL and narrow published widgets", async ({
  page,
}) => {
  test.setTimeout(90000);
  const workspace = await createWorkspace(page);
  await page.setViewportSize({ width: 320, height: 850 });
  for (const locale of ["en", "ur", "es", "nl", "ar"]) {
    const tool = await createTool(page, workspace, "Locale " + locale, {
      locale,
    });
    const url = await publishTool(page, workspace, tool.id);
    await page.goto(url);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute(
      "dir",
      ["ur", "ar"].includes(locale) ? "rtl" : "ltr",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const current = await (
      await page.request.get(`/api/workspaces/${workspace}/widgets/${tool.id}`)
    ).json();
    expect(
      (
        await page.request.post(
          `/api/workspaces/${workspace}/widgets/${tool.id}/unpublish`,
          {
            headers: { Origin: origin, "If-Match": `"${current.revision}"` },
            data: {},
          },
        )
      ).status(),
    ).toBe(200);
  }
  await noBrowserStorage(page);
});
