import { test, expect, firefox } from "@playwright/test";
import axe from "axe-core";
import {
  createWorkspace,
  seedDisplayPreferences,
  createTool,
  pick,
  noBrowserStorage,
  publishTool,
} from "./live-workspace";

for (const viewport of [
  { name: "desktop", width: 1440, height: 1000, dir: "ltr" },
  { name: "mobile", width: 390, height: 844, dir: "ltr" },
  { name: "narrow-rtl", width: 320, height: 830, dir: "rtl" },
  { name: "dark-desktop", width: 1440, height: 1000, dir: "ltr" },
  { name: "dark-mobile-rtl", width: 390, height: 844, dir: "rtl" },
]) {
  test(`Product surfaces remain usable and accessible at ${viewport.name}`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.setViewportSize(viewport);
    const workspace = await createWorkspace(page, "Product review workspace");
    const account = await (
      await page.request.get("/api/settings/account")
    ).json();
    const appearance = viewport.name.startsWith("dark") ? "dark" : "light";
    const saved = await page.request.patch("/api/settings/account", {
      headers: {
        Origin: "http://127.0.0.1:3097",
        "If-Match": `"${account.revision}"`,
      },
      data: {
        displayName: "Product reviewer",
        preferences: {
          language: viewport.dir === "rtl" ? "ar" : "en",
          appearance,
        },
      },
    });
    expect(saved.ok()).toBe(true);
    const toolName = "Customer estimate";
    const tool = await createTool(page, workspace, toolName);
    const failures: string[] = [];
    page.on("pageerror", (error) => failures.push(error.message));
    async function review(name: string) {
      await page.evaluate((source) => {
        const config = document.querySelector("#widget-config");
        const script = document.createElement("script");
        if (config instanceof HTMLScriptElement) script.nonce = config.nonce;
        script.textContent = source;
        document.head.append(script);
      }, axe.source);
      const violations = await page.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((v) => ({
          id: v.id,
          targets: v.nodes.map((n) => n.target),
        })),
      );
      expect.soft(violations, name + " accessibility").toEqual([]);
      expect
        .soft(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " viewport overflow",
        )
        .toBe(true);
      expect
        .soft(await page.locator("main").innerText(), name + " copy")
        .not.toContain("�");
      expect
        .soft(
          await page.locator('main a[href="#"]').count(),
          name + " placeholder links",
        )
        .toBe(0);
      await page.screenshot({
        path: `../../tmp/product-review/${viewport.name}-${name}.png`,
        fullPage: true,
      });
    }
    async function open(path: string, heading: string) {
      await page.goto(path);
      await expect(page.locator("h1")).toHaveText(heading);
      await expect(page.locator("html")).toHaveAttribute(
        "data-appearance",
        appearance,
      );
      await expect(page.locator("html")).toHaveAttribute("dir", viewport.dir);
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    }
    await open(`/workspaces?workspace=${workspace}`, "Workspace dashboard");
    await expect(
      page.locator(".db-live-tools").getByText(toolName, { exact: true }),
    ).toBeVisible();
    await review("dashboard");
    await open(
      `/onboarding?workspace=${workspace}`,
      "Let’s build your first tool",
    );
    await page
      .getByRole("button", { name: "Get started", exact: true })
      .waitFor();
    await review("onboarding");
    await open(`/workspaces/tools?workspace=${workspace}`, "My tools");
    await page.getByRole("heading", { name: toolName, exact: true }).waitFor();
    await review("tools");
    await page
      .getByRole("button", { name: "Open template library", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Use Printing quote", exact: true })
      .waitFor();
    await review("catalogue");
    await open(
      `/workspaces/builder?workspace=${workspace}&tool=${tool.id}`,
      toolName,
    );
    await page
      .getByRole("button", { name: "Quantity (copies)", exact: true })
      .click();
    await review("builder");
    await pick(page, "Editor section", "Rules");
    await page
      .locator("summary")
      .filter({ hasText: /^pricing$/ })
      .click();
    await page.getByLabel("Unit Rate", { exact: true }).waitFor();
    await review("rules");
    await open(`/publishing?workspace=${workspace}&tool=${tool.id}`, toolName);
    await review("publishing");
    await open(
      `/workspaces/leads?workspace=${workspace}`,
      "Turn interest into your next conversation.",
    );
    await page
      .getByText(
        "No inquiries match this view. Share a published tool or adjust your filters.",
        { exact: true },
      )
      .waitFor();
    await review("leads");
    await page.getByRole("button", { name: "Analytics", exact: true }).click();
    await page
      .getByText("Conversion will appear after the first recorded start.", {
        exact: false,
      })
      .waitFor();
    await review("analytics");
    await open(
      `/workspaces/resources?workspace=${workspace}`,
      "Knowledge that powers your tools",
    );
    await page
      .getByRole("heading", { name: "Rate-card library", exact: true })
      .waitFor();
    await review("resources");
    await open(
      `/workspaces/settings?workspace=${workspace}`,
      "Business & settings",
    );
    await review("settings");
    await page.getByRole("button", { name: "Team", exact: true }).click();
    await page.getByLabel("Invite email", { exact: true }).waitFor();
    await review("team");
    await page
      .getByRole("button", { name: "Integrations", exact: true })
      .click();
    await page.getByLabel("Endpoint URL", { exact: true }).waitFor();
    await review("integrations");
    await open(`/billing?workspace=${workspace}`, "Room to grow");
    await expect(page.locator(".billing-notice")).toContainText(
      "Local sandbox",
    );
    await review("billing");
    await page.getByRole("button", { name: "Plans", exact: true }).click();
    await review("plans");
    const publicUrl = await publishTool(page, workspace, tool.id);
    await page
      .getByRole("button", { name: "Create private review link", exact: true })
      .click();
    const preview = page.getByRole("link", {
      name: "Open private review",
      exact: true,
    });
    await preview.waitFor();
    const previewUrl = await preview.getAttribute("href");
    expect(previewUrl).toBeTruthy();
    await page.goto(previewUrl ?? "/workspaces");
    await expect(page.locator("h1")).toHaveText(toolName);
    await review("private-review-en");
    await page.goto(publicUrl);
    await expect(page.locator("h1")).toHaveText(toolName);
    await review("public-customer-en");
    await noBrowserStorage(page);
    expect(failures).toEqual([]);
  });
}

test("Saved display preferences apply across Studio, refresh and independent Firefox login", async ({
  page,
}) => {
  test.setTimeout(60000);
  const workspace = await createWorkspace(page);
  await seedDisplayPreferences(page, "ar", "light");
  await page.goto(`/workspaces/settings?workspace=${workspace}`);
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Language", exact: true }),
  ).toBeDisabled();
  await page.getByRole("radio", { name: "Dark", exact: true }).check();
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto(`/workspaces/tools?workspace=${workspace}`);
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const browser = await firefox.launch({ channel: undefined });
  try {
    const context = await browser.newContext({
      baseURL: "http://127.0.0.1:3097",
    });
    const second = await context.newPage();
    const signed = await second.request.post("/auth", {
      headers: { Origin: "http://127.0.0.1:3097" },
      data: {
        action: "login",
        email: "owner@example.test",
        password: "Local-only-test-123",
      },
    });
    expect(signed.ok()).toBe(true);
    await second.goto(`/workspaces/settings?workspace=${workspace}`);
    await expect(second.locator("html")).toHaveAttribute(
      "data-appearance",
      "dark",
    );
    await expect(second.locator("html")).toHaveAttribute("dir", "rtl");
    await second
      .getByRole("button", { name: "Preferences", exact: true })
      .click();
    await second.getByRole("radio", { name: "Light", exact: true }).check();
    await second
      .getByRole("button", { name: "Save preferences", exact: true })
      .click();
    await expect(second.locator("html")).toHaveAttribute(
      "data-appearance",
      "light",
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute(
      "data-appearance",
      "light",
    );
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await seedDisplayPreferences(second, "en", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await noBrowserStorage(second);
  } finally {
    await browser.close();
  }
  await noBrowserStorage(page);
});

test("Tool list and details recover from failed reads without leaving stale errors", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace, "Retry saved tool");
  const path = `**/api/workspaces/${workspace}/widgets/${tool.id}`;
  await page.route(path, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto(`/workspaces/tools?workspace=${workspace}&tool=${tool.id}`);
  await expect(page.locator("main [role=alert]")).toContainText(
    "temporarily unavailable",
  );
  await page.unroute(path);
  await page
    .getByRole("button", { name: "Retry loading tools", exact: true })
    .click();
  await expect(page.getByLabel("Tool name", { exact: true })).toHaveValue(
    "Retry saved tool",
  );
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
  await page.goto(`/workspaces/tools?workspace=${workspace}`);
  await page.route(path, (route) => route.fulfill({ status: 503, json: {} }));
  await page
    .getByRole("button", { name: "Test Retry saved tool", exact: true })
    .click();
  await expect(page.locator("main [role=alert]")).toContainText(
    "temporarily unavailable",
  );
  await page.unroute(path);
  await page
    .getByRole("button", { name: "Reload latest tool", exact: true })
    .click();
  await expect(page.getByLabel("Tool name", { exact: true })).toHaveValue(
    "Retry saved tool",
  );
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});

test("A late display-preference read cannot overwrite a newer server save", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const original = await (
    await page.request.get("/api/settings/account")
  ).json();
  const reset = await page.request.patch("/api/settings/account", {
    headers: {
      Origin: "http://127.0.0.1:3097",
      "If-Match": `"${original.revision}"`,
    },
    data: {
      displayName: "Preference race reviewer",
      preferences: { language: "en", appearance: "light" },
    },
  });
  expect(reset.ok()).toBe(true);
  let release = () => {},
    captured = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    captured = resolve;
  });
  await page.route("**/api/settings/account", async (route) => {
    if (
      route.request().method() === "GET" &&
      !route.request().headers()["content-type"]
    ) {
      const response = await route.fetch();
      captured();
      await held;
      await route.fulfill({ response });
    } else await route.continue();
  });
  try {
    await page.goto(`/workspaces/settings?workspace=${workspace}`);
    await ready;
    await page
      .getByRole("button", { name: "Preferences", exact: true })
      .click();
    await page.getByRole("radio", { name: "Dark", exact: true }).check();
    await page
      .getByRole("button", { name: "Save preferences", exact: true })
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-appearance",
      "dark",
    );
    const returned = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/settings/account") &&
        response.request().method() === "GET" &&
        !response.request().headers()["content-type"],
    );
    release();
    await (await returned).finished();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-appearance",
      "dark",
    );
    const saved = await (
      await page.request.get("/api/settings/account")
    ).json();
    expect(saved.preferences.appearance).toBe("dark");
  } finally {
    release();
    const latest = await (
      await page.request.get("/api/settings/account")
    ).json();
    const restored = await page.request.patch("/api/settings/account", {
      headers: {
        Origin: "http://127.0.0.1:3097",
        "If-Match": `"${latest.revision}"`,
      },
      data: {
        displayName: original.displayName || "Product reviewer",
        preferences: original.preferences,
      },
    });
    expect(restored.ok()).toBe(true);
  }
});
