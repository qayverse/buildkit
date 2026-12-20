import { test, expect } from "@playwright/test";
import { readProjection } from "../src/app/public-runtime/projection";
import { renderWidget } from "../src/app/public-runtime/render";
import { findSystemTemplate } from "../../api/src/discovery/template-catalogue";
import { evaluateWithAddons } from "../../api/src/runtime/evaluate-with-addons";
if (process.env.BUILDKIT_TEST_BROWSER)
  test.use({
    launchOptions: { executablePath: process.env.BUILDKIT_TEST_BROWSER },
  });
test("mobile wedding quote uses the published menu and fits the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const t = findSystemTemplate("wedding-marquee")!;
  const config = { ...t.defaultConfig, currency: t.defaultCurrency };
  const html = renderWidget(
    readProjection({
      slug: "venue-test",
      name: t.title,
      versionChecksum: "test-checksum",
      isPreview: false,
      config,
    }),
    "https://venue.test",
    "test",
  );
  const problems: string[] = [];
  page.on("pageerror", (err) => problems.push(err.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/")
      return route.fulfill({ contentType: "text/html", body: html });
    if (url.pathname === "/widget.css" || url.pathname === "/widget-runtime.js")
      return route.fulfill({ path: "public" + url.pathname });
    if (url.pathname.endsWith("/evaluate")) {
      const body = route.request().postDataJSON();
      return route.fulfill({
        json: {
          ...evaluateWithAddons({
            config,
            inputs: body.inputs,
            acceptedAddonIds: [],
            declinedAddonIds: [],
          }),
          localeContract: { bcp47: "en-PK" },
        },
      });
    }
    return route.fulfill({ status: 204 });
  });
  await page.goto("https://venue.test/");
  expect(problems).toEqual([]);
  await page.locator('[data-field="date"]').fill("2099-02-14");
  await expect(page.locator(".menu-price")).toContainText("795,000");
  await page.locator('[value="Classic"]').focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".menu-price")).toContainText("555,000");
  await page.locator('[value="Gold"]').check();
  for (const label of ["Premium decor", "Sound system", "Valet parking"])
    await page.locator('[value="' + label + '"]').check();
  await page.locator("#calculate").click();
  await expect(page.locator("#total")).toContainText("1,065,000");
  await expect(page.locator("#contact")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(problems).toEqual([]);
});
