import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { defaults, initial, storageKey } from "../src/app/model";
async function seed(page: Page) {
  await page.goto("/tools");
  await page.evaluate(
    ({ key, data }) => localStorage.setItem(key, JSON.stringify(data)),
    {
      key: storageKey,
      data: {
        ...defaults,
        tools: [
          {
            ...initial,
            id: "one",
            name: "Print quote",
            business: "Internal business",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/publishing?id=one");
}
async function approve(page: Page) {
  await page.getByLabel("Reviewer name").fill("Owner");
  await page
    .getByLabel(
      "I checked the customer experience, prices and publishing settings.",
    )
    .check();
  await page.getByText("Save reviewed version", { exact: true }).click();
  await expect(
    page.getByText("Publish reviewed version", { exact: true }),
  ).toBeEnabled();
}
test("review snapshot, changed settings, restore and unavailable service", async ({
  page,
}) => {
  await seed(page);
  await page
    .getByRole("button", { name: "Customer preview", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("$30.00");
  await page.keyboard.press("Escape");
  await approve(page);
  const release = await page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k)!).tools[0].publication.releases[0],
    storageKey,
  );
  expect(release.checksum).toMatch(/^[a-f0-9]{64}$/);
  expect(release.snapshot.business).toBeUndefined();
  await page.getByText("Settings", { exact: true }).click();
  await page.getByLabel("URL slug").fill("Changed slug");
  await expect(page.getByText("Save settings", { exact: true })).toBeDisabled();
  await page.getByLabel("URL slug").fill("changed-slug");
  await page.getByText("Save settings", { exact: true }).click();
  await page.getByText("Review", { exact: true }).click();
  await expect(
    page.getByText("Publish reviewed version", { exact: true }),
  ).toBeDisabled();
  await page.getByText("Versions", { exact: true }).click();
  await page.getByText("Restore this version to draft").click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByText("Restore this version to draft").click();
  await page.getByText("Confirm restore draft").click();
  await page.getByText("Review", { exact: true }).click();
  await page.getByText("Publish reviewed version", { exact: true }).click();
  await page.getByText("Confirm publish", { exact: true }).click();
  await expect(page.locator("main [role=alert]")).toContainText(
    "awaiting connection",
  );
});
test("connected response contract exposes distribution and supports revocation", async ({
  page,
}) => {
  await seed(page);
  await approve(page);
  await page.route("**/api/publishing", (route) => {
    const body = route.request().postDataJSON();
    if (body.action === "create-review-link")
      return route.fulfill({
        json: {
          url: "https://review.example.test/token",
          token: "review-token",
        },
      });
    if (body.action === "revoke-review-link")
      return route.fulfill({ json: { status: "revoked" } });
    if (body.action === "unpublish")
      return route.fulfill({ json: { status: "unpublished" } });
    return route.fulfill({
      json: {
        url: "https://tools.example.test/print",
        checksum: body.checksum,
      },
    });
  });
  await page.getByText("Publish reviewed version", { exact: true }).click();
  await page.getByText("Confirm publish", { exact: true }).click();
  await expect(page.getByText("Service confirmed publication.")).toBeVisible();
  await page.getByText("Share & embed", { exact: true }).click();
  await expect(page.getByLabel("Embed code")).toContainText(
    'src="https://tools.example.test/print"',
  );
  await page.getByText("Create approval link").click();
  await expect(page.getByText("Open client review")).toHaveAttribute(
    "href",
    "https://review.example.test/token",
  );
  await page.getByText("Revoke review link").click();
  await expect(page.getByText("Open client review")).toHaveCount(0);
  await page.getByText("Versions", { exact: true }).click();
  await page.getByText("Request unpublish").click();
  await page.getByText("Confirm unpublish", { exact: true }).click();
  await expect(
    page.getByText("Service confirmed unpublication."),
  ).toBeVisible();
});
test("publishing page is usable on narrow RTL screens", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await seed(page);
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
});
