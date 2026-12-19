import { test, expect } from "@playwright/test";
import { createWorkspace } from "./live-workspace";
import { safeUrl, validBilling } from "../src/app/billing/contracts";
const billing = {
  planId: "basic",
  status: "active",
  interval: "monthly",
  revision: '"1"',
  plans: [
    {
      id: "basic",
      name: "Basic",
      description: "Start building",
      currency: "USD",
      monthly: 0,
      yearly: 0,
      features: ["Draft tools"],
    },
    {
      id: "business",
      name: "Business",
      description: "More capacity",
      currency: "USD",
      monthly: 2900,
      yearly: 29000,
      features: ["Additional capacity"],
    },
  ],
  usage: [{ label: "Tools", used: 9, limit: 10 }],
  invoices: [
    {
      id: "i",
      date: "2026-01-01",
      amount: 2900,
      currency: "USD",
      status: "paid",
      url: "https://billing.example.test/invoice",
    },
  ],
  payment: { brand: "Visa", last4: "4242", expiry: "12/28" },
};

test("plan comparison, consent and secure checkout contract", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  let headers: Record<string, string> = {};
  await page.route(`**/api/workspaces/${workspace}/billing`, (route) => {
    if (route.request().method() === "POST") {
      headers = route.request().headers();
      return route.fulfill({
        json: { url: "https://billing.example.test/checkout" },
      });
    }
    return route.fulfill({ json: billing });
  });
  await page.goto(`/billing?workspace=${workspace}`);
  await expect(page.getByText("Approaching your limit")).toBeVisible();
  await page.getByRole("button", { name: "Plans", exact: true }).click();
  await page.getByRole("button", { name: "Yearly", exact: true }).click();
  await expect(page.getByText("$290.00", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Choose plan", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Continue securely" }),
  ).toBeDisabled();
  await page.getByLabel("I reviewed this billing change.").check();
  await page.getByRole("button", { name: "Continue securely" }).click();
  await expect(
    page.getByRole("link", { name: /Open secure billing/ }),
  ).toHaveAttribute("href", "https://billing.example.test/checkout");
  expect(headers["idempotency-key"]).toBeTruthy();
  expect(headers["if-match"]).toBe('"1"');
});

test("cancellation confirmation, payment recovery and invoices", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  await page.route(`**/api/workspaces/${workspace}/billing`, (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? { billing: { ...billing, status: "canceling" } }
          : { ...billing, status: "past_due" },
    }),
  );
  await page.goto(`/billing?workspace=${workspace}`);
  await expect(page.getByText("Payment needs attention")).toBeVisible();
  await page
    .getByRole("button", { name: "Cancel subscription", exact: true })
    .click();
  await page.getByRole("button", { name: "Go back" }).click();
  await page
    .getByRole("button", { name: "Cancel subscription", exact: true })
    .click();
  await page.getByLabel("I reviewed this billing change.").check();
  await page.getByRole("button", { name: "Continue securely" }).click();
  await expect(page.getByText(/Cancellation is scheduled/)).toBeVisible();
  await page
    .getByRole("button", { name: "Payment & invoices", exact: true })
    .click();
  await expect(page.getByText(/Visa ending 4242/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download invoice" }),
  ).toHaveAttribute("href", "https://billing.example.test/invoice");
});

test("unavailable billing and invalid destinations fail safely", async ({
  page,
}) => {
  expect(
    validBilling({ ...billing, plans: [{ ...billing.plans[0], monthly: -1 }] }),
  ).toBe(false);
  expect(() => safeUrl("javascript:alert(1)")).toThrow();
  const workspace = await createWorkspace(page);
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/billing");
  await expect(page.locator("main [role=alert]")).toHaveText(
    "Choose a workspace to continue.",
  );
  await page.route(`**/api/workspaces/${workspace}/billing`, (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto(`/billing?workspace=${workspace}`);
  await expect(
    page.getByRole("alert").filter({ hasText: "awaiting connection" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
