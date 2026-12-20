import { test, expect } from "@playwright/test";
import {
  UniversalWidgetConfigSchema,
  evaluateSampleWidget,
  type UniversalWidgetConfig,
} from "../../api/src/widgets/universal-widget.schema";
import { readProjection } from "../src/app/public-runtime/projection";
import { renderWidget } from "../src/app/public-runtime/render";
if (process.env.BUILDKIT_TEST_BROWSER)
  test.use({
    launchOptions: { executablePath: process.env.BUILDKIT_TEST_BROWSER },
  });
test("build, reopen and test a custom venue without a template", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90000);
  const workspace = "cba74d46-4ac3-41c2-bba6-985e799115d5",
    id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const path = "/api/workspaces/" + workspace + "/widgets";
  let config: UniversalWidgetConfig | undefined;
  let slug = "";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/**", async (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p.endsWith("/settings/account"))
      return r.fulfill({
        json: { preferences: { appearance: "light", language: "en" } },
      });
    if (p.endsWith("/settings"))
      return r.fulfill({
        json: { role: "owner", profile: {}, workspace: { name: "Example" } },
      });
    if (p === path && r.request().method() === "POST") {
      const body = r.request().postDataJSON();
      expect(body.source).toBe("blank");
      config = UniversalWidgetConfigSchema.parse(body.config);
      slug = body.slug;
      return r.fulfill({ status: 503, json: {} });
    }
    if (p === path && slug)
      return r.fulfill({ json: { items: [{ id, slug }] } });
    if (p === path + "/" + id)
      return r.fulfill({
        json: {
          id,
          name: "Venue",
          revision: 1,
          config,
          templateId: "blank",
          versions: [],
        },
      });
    if (p.endsWith("/ai/propose-edit") && config) {
      const data = r.request().postDataJSON();
      const answered = data.answers?.amount === "160000";
      return r.fulfill({
        json: {
          sourceRevision: 1,
          clarificationQuestions: answered
            ? []
            : [
                {
                  prompt: "New venue fee",
                  type: "number",
                  id: "amount",
                  required: true,
                },
              ],
          diffSummary: ["Update the base fee"],
          proposedConfig: {
            ...config,
            pricing: { ...config.pricing, baseFee: 160000 },
          },
          example: { answers: ["Guests = 300"], result: "PKR 1030000" },
        },
      });
    }
    if (p.endsWith("/simulate")) {
      const body = r.request().postDataJSON();
      return r.fulfill({
        json: evaluateSampleWidget(body.configOverride, body.inputs),
      });
    }
    return r.fulfill({ json: { items: [] } });
  });
  await page.goto(
    (process.env.MANUAL_STUDIO_ORIGIN ?? baseURL ?? "http://127.0.0.1:3000") +
      "/workspaces/tools?workspace=" +
      workspace,
  );
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click({ timeout: 15000 });
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value, { timeout: 8000 });
  await click("Create tool");
  const chooser = page.getByRole("dialog", { name: "Create tool" });
  await expect(
    chooser.getByRole("link", { name: /Choose a template/ }),
  ).toHaveAttribute("href", /library=1$/);
  await chooser.getByRole("link", { name: /Choose a template/ }).click();
  await click("Describe your tool with AI");
  await page.getByText(/Set up prices yourself/).click();
  await page.getByLabel("Price per item").fill("0.20");
  await fill("One-time fee", "10");
  await page.getByLabel(/Offer a lower price/).check();
  await fill("Lower unit price", "0.15");
  await fill("Try a quantity", "101");
  await expect(page.getByText(/Discount all units/)).toContainText("25.15");
  await expect(page.getByText(/Discount only the extra/)).toContainText(
    "30.15",
  );
  await page.goBack();
  await click("Create tool");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Create new tool/ })
    .click({ timeout: 5000 });
  await chooser.getByRole("link", { name: /Start from scratch/ }).click();
  await page.waitForURL("**&start=manual");

  await fill("Tool name", "Venue");
  await expect(
    page.getByRole("button", { name: "Create private draft" }),
  ).toBeDisabled();
  const kind = page.getByLabel("What should customers get?");
  await kind.selectOption("eligibility");
  await fill("Question name", "Seats");
  await fill("Cutoff", "1");
  await expect(
    page.getByRole("button", { name: "Create private draft" }),
  ).toBeDisabled();
  await fill("Cutoff", "10");
  await expect(
    page.getByRole("button", { name: "Create private draft" }),
  ).toBeEnabled();
  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });
  await kind.selectOption("quote");
  await click("Number");
  await fill("Question name", "Guests");
  await fill("Minimum", "150");
  await fill("Maximum", "800");
  await click("Pick one");
  await fill("Question name", "Menu");
  await fill("Option 1", "Gold");
  await fill("Price (PKR)", "2650");
  await page.getByLabel("Apply each option price").selectOption({ index: 1 });
  await expect(
    page.getByRole("button", { name: "Remove question 1" }),
  ).toBeDisabled();
  await click("Pick several");
  await fill("Question name", "Extras");
  await fill("Option 1", "Decor");
  await fill("Price (PKR)", "75000");
  await fill("Fixed charge", "-1");
  await expect(
    page.getByRole("button", { name: "Create private draft" }),
  ).toBeDisabled();
  await fill("Fixed charge", "150000");
  await page.setViewportSize({ width: 375, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1340, height: 900 });
  await click("Create private draft");
  await page.waitForURL("**/workspaces/builder?**", { timeout: 20000 });
  await expect(
    page.getByText("Customer questions", { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await page.reload();
  await expect(
    page.getByText("Customer questions", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page
    .getByText("Live preview", { exact: true })
    .first()
    .click({ timeout: 5000 });
  await expect(
    page.getByText("Rs. 2,650 per guest", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("+ Rs. 75,000", { exact: true })).toBeVisible();
  await fill("Guests", "300");
  await page.getByLabel("Gold").check();
  await page.getByLabel("Decor").check();
  await click("Calculate estimate");
  await expect(page.locator("output")).toContainText("1,020,000");
  await page.getByText("AI assistant", { exact: true }).first().click();
  await fill("Change instructions", "Update the venue fee");
  await page.getByLabel(/Use one AI credit/).check();
  await click("Generate proposal");
  await expect(page.getByText("Try changes in Live preview")).toHaveCount(0);
  await fill("New venue fee", "160000");
  await page.getByLabel(/Use one AI credit/).check();
  await click("Refine proposal");
  await expect(page.getByText(/Example result/)).toContainText("1030000");
  await page.getByLabel(/I reviewed the proposed/).check();
  await click("Try changes in Live preview");
  await fill("Guests", "300");
  await page.getByLabel("Gold").check();
  await page.getByLabel("Decor").check();
  await click("Calculate estimate");
  await expect(page.locator("output")).toContainText("1,030,000");
  await click("Undo");
  await expect(
    page.getByRole("button", { name: "Discard changes" }),
  ).toBeDisabled();
  if (!config) throw Error("Draft was not created");
  const html = renderWidget(
    readProjection({
      name: "Venue",
      slug: "venue",
      config,
      versionChecksum: "test",
      isPreview: false,
    }),
    "https://manual.test",
    "test",
  );
  await page.route("https://manual.test/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/")
      return route.fulfill({ contentType: "text/html", body: html });
    if (path === "/widget.css" || path === "/widget-runtime.js")
      return route.fulfill({ path: "public" + path });
    if (path.endsWith("/evaluate") && config)
      return route.fulfill({
        json: {
          ...evaluateSampleWidget(
            config,
            route.request().postDataJSON().inputs,
          ),
          localeContract: { bcp47: "en-PK" },
        },
      });
    return route.fulfill({ status: 204 });
  });
  await page.goto("https://manual.test");
  await expect(
    page.getByText("Rs. 2,650 per guest", { exact: true }),
  ).toBeVisible();
  await page.locator("input[type=number]").fill("300");
  await page.getByLabel("Gold").check();
  await page.getByLabel("Decor").check();
  await page.locator("#calculate").click();
  await expect(page.locator("#total")).toContainText("1,020,000");
  await page.locator("#open-form").click();
  await expect(page.locator("#contact")).toBeVisible();
  expect(errors).toEqual([]);
});
