import { expect, test } from "@playwright/test";
import { articles, canOpen } from "../src/app/workspaces/guide/articles";

const workspace = "11111111-1111-4111-8111-111111111111";
const guide = "/workspaces/guide?workspace=" + workspace;

test("guide articles enforce the Studio role matrix", () => {
  expect(new Set(articles.map((a) => a.slug)).size).toBe(9);
  for (const role of ["owner", "admin", "editor", "analyst"]) {
    const allowed = articles
      .filter((article) =>
        canOpen(article, {
          role,
          editTools: role !== "analyst",
          publishTools: ["admin", "owner"].includes(role),
          manageBilling: role === "owner",
          businessReady: true,
        }),
      )
      .map((article) => article.slug);
    expect(allowed).toEqual(
      articles
        .map((a) => a.slug)
        .filter((slug) => {
          if (slug === "plans-settings") return role === "owner";
          if (["manage-team", "webhooks", "publish-share"].includes(slug))
            return role === "owner" || role === "admin";
          if (["start-tool", "edit-test", "follow-up"].includes(slug))
            return role !== "analyst";
          return true;
        }),
    );
  }
});

test("guide search, bookmarks and safe tool selection", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/settings"))
      return route.fulfill({
        json: { workspace: { name: "Example" }, role: "owner", profile: {} },
      });
    if (path.endsWith("/widgets"))
      return route.fulfill({
        json: {
          items: [
            {
              id: "22222222-2222-4222-8222-222222222222",
              workspaceId: workspace,
              status: "draft",
              name: "Print estimate",
            },
            {
              id: "33333333-3333-4333-8333-333333333333",
              workspaceId: "44444444-4444-4444-8444-444444444444",
              status: "draft",
              name: "Foreign tool",
            },
          ],
          nextCursor: null,
        },
      });
    return route.fulfill({
      json: { preferences: { appearance: "light", language: "en" } },
    });
  });
  await page.goto(guide);
  await expect(page.locator(".manual-topic")).toHaveCount(9);
  const search = page.getByLabel("Search product guide");
  await search.fill("xyz-no-topic");
  await expect(page.getByText("No matching articles")).toBeVisible();
  await search.press("Escape");
  await page.getByRole("link", { name: /Edit and test/ }).click();
  await expect(
    page.getByRole("link", { name: "Print estimate" }),
  ).toHaveAttribute("href", /builder.*tool=22222222/);
  await expect(page.getByText("Foreign tool")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Edit and test" }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.locator(".manual-topic")).toHaveCount(9);
});

test("top bar changes the saved appearance and restores it on failure", async ({
  page,
}) => {
  let appearance = "light";
  let fail = false;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    if (!request.url().endsWith("/settings/account"))
      return route.fulfill({
        json: { workspace: { name: "Example" }, role: "owner", profile: {} },
      });
    if (request.method() === "PATCH") {
      if (fail) return route.fulfill({ status: 503 });
      expect(request.headers()["if-match"]).toBe('"1"');
      expect(request.postDataJSON().preferences.language).toBe("en");
      appearance = request.postDataJSON().preferences.appearance;
    }
    return route.fulfill({
      json: {
        displayName: "Example",
        email: "test@example.com",
        revision: 1,
        preferences: { language: "en", appearance },
      },
    });
  });
  await page.goto(guide);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect.poll(() => appearance).toBe("dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(page.locator(".manual-topic")).toHaveCount(9);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  fail = true;
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(
    page.getByText(/previous appearance has been restored/),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
});
