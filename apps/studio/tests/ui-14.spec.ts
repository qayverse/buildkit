import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { validAdmin } from "../src/app/admin/contracts";
import { origin } from "./live-workspace";
async function signInAs(page: Page, email: string) {
  const signed = await page.request.post("/auth", {
    headers: { Origin: origin },
    data: { action: "login", email, password: "Local-only-test-123" },
  });
  expect(signed.status()).toBe(200);
}

const record = {
  id: "workspace-one",
  name: "Northstar",
  status: "active",
  detail: "Scoped support record",
  updatedAt: "2026-01-01T00:00:00Z",
  revision: '"1"',
};
const fixture = {
  authorized: true,
  mfa: true,
  scope: "ticket-123",
  revision: '"1"',
  users: [record],
  workspaces: [record],
  subscriptions: [record],
  templates: [record],
  services: [
    {
      ...record,
      id: "service-one",
      name: "Failed job \uFFFD queue",
      status: "degraded",
    },
  ],
  audit: [
    {
      id: "a",
      actor: "Support \uFFFD account",
      action: "Opened support scope \uFFFD verified",
      scope: "ticket-123",
      at: "2026-01-01T00:00:00Z",
    },
  ],
  metrics: [{ label: "AI tokens", value: 123, unit: "tokens" }],
};

test("scope verification rejects missing MFA and unavailable service", async ({
  page,
}) => {
  await signInAs(page, "owner@example.test");
  expect(validAdmin({ ...fixture, mfa: false })).toBe(false);
  expect(validAdmin({ ...fixture, scope: "" })).toBe(false);
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Administrator verification required" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Workspaces", exact: true }),
  ).toHaveCount(0);
});

test("scoped suspension requires reason, ID and server confirmation", async ({
  page,
}) => {
  await signInAs(page, "admin@example.test");
  let action: Record<string, unknown> = {};
  let headers: Record<string, string> = {};
  await page.route("**/api/admin", (route) => {
    if (route.request().method() === "POST") {
      action = route.request().postDataJSON();
      headers = route.request().headers();
      return route.fulfill({
        json: {
          ...fixture,
          workspaces: [{ ...record, status: "suspended", revision: '"2"' }],
        },
      });
    }
    return route.fulfill({ json: fixture });
  });
  await page.goto("/admin");
  await page.getByRole("button", { name: "Workspaces", exact: true }).click();
  await page.getByRole("button", { name: "Inspect Northstar" }).click();
  await page.getByRole("button", { name: "Suspend access" }).click();
  await expect(
    page.getByRole("button", { name: "Confirm action" }),
  ).toBeDisabled();
  await page.getByLabel("Support reason").fill("Confirmed abuse report");
  await page.getByLabel("Type record ID to confirm").fill("workspace-one");
  await page.getByRole("button", { name: "Confirm action" }).click();
  await expect(
    page.getByText("Administration service confirmed the change."),
  ).toBeVisible();
  await expect(page.locator("td .admin-state")).toHaveText("suspended");
  expect(action.scope).toBe("ticket-123");
  expect(action.action).toBe("suspend");
  expect(headers["idempotency-key"]).toBeTruthy();
  expect(headers["if-match"]).toBe('"1"');
});

test("narrow admin supports search, audit and usage with accessible controls", async ({
  page,
}) => {
  await signInAs(page, "admin@example.test");
  await page.setViewportSize({ width: 320, height: 850 });
  await page.route("**/api/admin", (route) => route.fulfill({ json: fixture }));
  await page.goto("/admin");
  await page
    .getByRole("button", { name: "Usage & costs", exact: true })
    .click();
  await expect(page.getByText("AI tokens", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Audit logs", exact: true }).click();
  await page.getByLabel("Search audit logs").fill("Support");
  await expect(
    page.getByText("Opened support scope · verified", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await expect(page.locator("main")).not.toContainText("\uFFFD");
  await page
    .getByRole("button", { name: "System health", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "Failed job · queue", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Inspect Failed job · queue",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator("main")).not.toContainText("\uFFFD");
  await expect(page.locator(".admin-state")).toHaveCSS("white-space", "nowrap");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((violation) => violation.id),
    ),
  ).toEqual([]);
});
