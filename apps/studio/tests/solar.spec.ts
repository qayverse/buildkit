import { test, expect } from "@playwright/test";
import { readProjection } from "../src/app/public-runtime/projection";
import { renderWidget } from "../src/app/public-runtime/render";
import { findSystemTemplate } from "../../api/src/discovery/template-catalogue";
import { evaluateWithAddons } from "../../api/src/runtime/evaluate-with-addons";
if (process.env.BUILDKIT_TEST_BROWSER)
  test.use({
    launchOptions: { executablePath: process.env.BUILDKIT_TEST_BROWSER },
  });
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
test("local demo shows the quoted package", async ({ page }) => {
  await page.goto(
    pathToFileURL(resolve("../../docs/product/solar-demo.html")).href,
  );
  await expect(page.locator("#price")).toHaveText("Rs. 500,000");
  await page.check("#battery");
  await expect(page.locator("#price")).toHaveText("Rs. 750,000");
});
for (const channel of ["both", "inbox", "whatsapp"]) {
  test("solar quote " + channel, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    const t = findSystemTemplate("solar-package-demo")!;
    const config = {
      ...t.defaultConfig,
      currency: t.defaultCurrency,
      leadCapture: {
        enabled: true,
        channel,
        direct: true,
        whatsappNumber: "+12025550123",
      },
    };
    const html = renderWidget(
      readProjection({
        slug: "solar",
        name: t.title,
        versionChecksum: "test-checksum",
        isPreview: false,
        config,
      }),
      "https://solar.test",
      "test",
    );
    const link = "https://wa.me/12025550123?text=Test";
    await page.route("**/*", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/")
        return route.fulfill({ contentType: "text/html", body: html });
      if (path === "/widget.css" || path === "/widget-runtime.js")
        return route.fulfill({ path: "public" + path });
      if (path.endsWith("/evaluate"))
        return route.fulfill({
          json: {
            ...evaluateWithAddons({
              config,
              inputs: route.request().postDataJSON().inputs,
              acceptedAddonIds: [],
              declinedAddonIds: [],
            }),
            sampleKW: 5,
            whatsappUrl: link,
            localeContract: { bcp47: "en-PK" },
          },
        });
      return route.fulfill({ status: 204 });
    });
    await page.goto("https://solar.test");
    await page
      .locator("#estimate button[type=submit]")
      .first()
      .click({ timeout: 3000 });
    await expect(page.locator("#solar-size")).toContainText("5 kW");
    await expect(page.locator("#contact")).toBeHidden();
    if (channel !== "inbox")
      await expect(page.locator("#direct-wa")).toHaveAttribute("href", link);
    else await expect(page.locator("#direct-wa")).toBeHidden();
    if (channel !== "whatsapp") {
      await page.locator("#open-form").click({ timeout: 3000 });
      await expect(page.locator("#contact")).toBeVisible();
    } else await expect(page.locator("#open-form")).toBeHidden();
  });
}
