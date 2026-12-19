import { test, expect } from "@playwright/test";
import axe from "axe-core";
import { analyzeConfiguration } from "../src/app/auth/configuration";
const configured = {
  STUDIO_ORIGIN: "https://studio.example.test",
  BUILDKIT_API_URL: "https://api.example.test",
  SUPABASE_URL: "https://auth.example.test",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture_only",
};
test("configuration normalizes root slashes and boundary whitespace without accepting unsafe origins or keys", () => {
  const padded = Object.fromEntries(
    Object.entries(configured).map(([name, value]) => [
      name,
      name === "SUPABASE_PUBLISHABLE_KEY"
        ? "  " + value + "\n"
        : "  " + value + "/  ",
    ]),
  );
  expect(analyzeConfiguration(padded)).toEqual({
    config: {
      studio: configured.STUDIO_ORIGIN,
      api: configured.BUILDKIT_API_URL,
      url: configured.SUPABASE_URL,
      key: configured.SUPABASE_PUBLISHABLE_KEY,
    },
    issues: [],
  });
  for (const variable of Object.keys(configured)) {
    const missing = analyzeConfiguration({ ...configured, [variable]: "" });
    expect(missing.config).toBeUndefined();
    expect(missing.issues).toContainEqual({ variable, reason: "missing" });
  }
  for (const value of [
    "http://public.example.test",
    "https://user:password@api.example.test",
    "https://api.example.test/api/v1",
    "https://api.example.test/?secret=value",
    "https://api.example.test/#fragment",
  ])
    expect(
      analyzeConfiguration({ ...configured, BUILDKIT_API_URL: value }).config,
    ).toBeUndefined();
  for (const key of [
    "sb_secret_fixture_only",
    "eyJlegacy-anon-key",
    "sb_publishable_has space",
  ])
    expect(
      analyzeConfiguration({ ...configured, SUPABASE_PUBLISHABLE_KEY: key })
        .issues,
    ).toContainEqual({
      variable: "SUPABASE_PUBLISHABLE_KEY",
      reason: "invalid_publishable_key",
    });
  expect(
    analyzeConfiguration({
      ...configured,
      STUDIO_ORIGIN: "http://localhost:3000/",
    }).config?.studio,
  ).toBe("http://localhost:3000");
});
test("missing deployment configuration returns a protected styled 503 and keeps sign-in reachable", async ({
  page,
  request,
}) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(503);
  expect(response?.headers()["cache-control"]).toContain("no-store");
  expect(response?.headers()["retry-after"]).toBe("5");
  expect(response?.headers()["x-buildkit-error"]).toBe("BK-AUTH-001");
  const policy = response?.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("style-src 'self'");
  expect(policy).not.toContain("unsafe-inline");
  await expect(
    page.getByRole("heading", {
      name: "Account service unavailable",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".availability-card")).toHaveCSS(
    "border-radius",
    "24px",
  );
  expect(await page.locator("script").count()).toBe(0);
  await expect(page.locator("body")).not.toContainText(
    /SUPABASE|BUILDKIT_API_URL|STUDIO_ORIGIN/,
  );
  await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
    "href",
    "",
  );
  expect((await request.get("/auth-unavailable.css")).status()).toBe(200);
  await expect(
    page.addScriptTag({ content: "window.__availabilityInjected = true" }),
  ).rejects.toThrow();
  expect(await page.evaluate(() => "__availabilityInjected" in window)).toBe(
    false,
  );
  await page.goto("/sign-in");
  await expect(
    page.getByText("Account access is not configured in this environment."),
  ).toBeVisible();
});
for (const viewport of [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
  { name: "narrow-rtl", width: 320, height: 850 },
]) {
  test(
    "unavailable page is readable, accessible and keyboard usable at " +
      viewport.name,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      if (viewport.name === "narrow-rtl")
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(viewport.width);
      await page.getByRole("link", { name: "Try again" }).focus();
      await expect(page.getByRole("link", { name: "Try again" })).toBeFocused();
      await page.evaluate(axe.source);
      expect(
        await page.evaluate(async () =>
          (await window.axe.run()).violations.map((violation) => violation.id),
        ),
      ).toEqual([]);
      await page.screenshot({
        path: "../../tmp/availability-review/" + viewport.name + ".png",
        fullPage: true,
      });
    },
  );
}
