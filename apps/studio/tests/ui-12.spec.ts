import { test, expect } from "@playwright/test";
import {
  createWorkspace,
  noBrowserStorage,
  seedDisplayPreferences,
} from "./live-workspace";
import {
  changeMember,
  initialConfiguration,
  validateConfiguration,
} from "../src/app/settings/configuration";

test("business profile persists and last owner is protected", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  await page.goto("/settings?workspace=" + workspace);
  await page
    .getByLabel("Business name", { exact: true })
    .fill("Northstar Works");
  await page
    .getByRole("button", { name: "Save business profile", exact: true })
    .click();
  await page.reload();
  await expect(page.getByLabel("Business name", { exact: true })).toHaveValue(
    "Northstar Works",
  );
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(page.locator(".owner-role")).toHaveText("Owner");
  await expect(
    page.getByRole("button", { name: "Remove member", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Invite email").fill("editor@example.com");
  await page
    .getByRole("button", { name: "Send invitation", exact: true })
    .click();
  await expect(
    page.getByLabel("Invitation link", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(
    page.getByText("editor@example.com", { exact: true }),
  ).toBeVisible();
  await noBrowserStorage(page);
});

test("narrow preferences and validation boundaries", async ({ page }) => {
  const configuration = initialConfiguration("Company");
  expect(() => changeMember(configuration.members, "local-owner")).toThrow(
    "active owner",
  );
  expect(
    validateConfiguration({ ...configuration, webhook: "javascript:alert(1)" }),
  ).toContain("HTTPS");
  expect(validateConfiguration({ ...configuration, tax: "100" })).toContain(
    "Tax",
  );
  await page.setViewportSize({ width: 320, height: 850 });
  const workspace = await createWorkspace(page);
  await seedDisplayPreferences(page, "ur", "light");
  await page.goto("/settings?workspace=" + workspace);
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Language", exact: true }),
  ).toBeDisabled();
  await page.getByRole("radio", { name: "Dark", exact: true }).check();
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("main.settings-page")).toHaveCSS(
    "direction",
    "rtl",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
