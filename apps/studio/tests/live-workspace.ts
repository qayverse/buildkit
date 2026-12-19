import { expect, type Page } from "@playwright/test";
export const origin = "http://127.0.0.1:3097";
export async function createWorkspace(
  page: Page,
  name = "Workspace regression",
) {
  const signed = await page.request.post("/auth", {
    headers: { Origin: origin },
    data: {
      action: "login",
      email: "owner@example.test",
      password: "Local-only-test-123",
    },
  });
  expect(signed.status()).toBe(200);
  const response = await page.request.post("/api/workspaces", {
    headers: { Origin: origin },
    data: { name, slug: "regression-" + crypto.randomUUID() },
  });
  expect(response.status()).toBe(201);
  const workspace: { id: string } = await response.json();
  return workspace.id;
}
export async function createTool(
  page: Page,
  workspace: string,
  name = "Regression quote",
  config?: Record<string, unknown>,
) {
  const response = await page.request.post(
    `/api/workspaces/${workspace}/widgets`,
    {
      headers: { Origin: origin },
      data: {
        source: "template",
        templateId: "printing-quote",
        config,
        name,
        slug: "quote-" + crypto.randomUUID(),
      },
    },
  );
  expect(response.status()).toBe(201);
  const tool: {
    id: string;
    slug: string;
    revision: number;
    config: Record<string, unknown>;
  } = await response.json();
  return tool;
}
export async function pick(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
export async function noBrowserStorage(page: Page) {
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });
}

export async function publishTool(page: Page, workspace: string, id: string) {
  await page.goto(`/publishing?workspace=${workspace}&tool=${id}`);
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
  await page
    .getByRole("button", { name: "Publish approved version", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "Your approved version is live.",
  );
  const url = await page
    .getByRole("link", { name: "Open published estimate", exact: true })
    .getAttribute("href");
  expect(url).toBeTruthy();
  return String(url);
}

// Seed existing locales via the API while Studio language selection is disabled.
export async function seedDisplayPreferences(
  page: Page,
  language: string,
  appearance: "light" | "dark",
) {
  const endpoint = "/api/settings/account";
  const response = await page.request.get(endpoint);
  expect(response.ok()).toBe(true);
  const account = await response.json();
  const result = await page.request.patch(endpoint, {
    headers: { Origin: origin, "If-Match": '"' + account.revision + '"' },
    data: {
      displayName: account.displayName || "Product reviewer",
      preferences: { language, appearance },
    },
  });
  expect(result.ok()).toBe(true);
}
