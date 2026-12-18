import { test, expect } from "@playwright/test";
import {
  changeMember,
  initialConfiguration,
  validateConfiguration,
} from "../src/app/settings/configuration";

test("business profile persists and last owner is protected", async ({
  page,
}) => {
  await page.goto("/settings");
  await page
    .getByLabel("Business name", { exact: true })
    .fill("Northstar Works");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.reload();
  await expect(page.getByLabel("Business name", { exact: true })).toHaveValue(
    "Northstar Works",
  );
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Confirm removal" }).click();
  await expect(page.getByRole("status")).toContainText(
    "at least one active owner",
  );
  await page.getByLabel("Invite email").fill("editor@example.com");
  await page
    .getByRole("button", { name: "Prepare invitation", exact: true })
    .click();
  await expect(page.locator(".settings-member")).toHaveCount(2);
  await page.reload();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(page.locator(".settings-member")).toHaveCount(2);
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
  await page.goto("/settings");
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  await page.getByRole("combobox", { name: "Language", exact: true }).click();
  await page.getByRole("option", { name: "ur", exact: true }).click();
  await expect(page.locator("main.settings-page")).toHaveAttribute(
    "dir",
    "rtl",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
