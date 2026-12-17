import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import axe from "axe-core";
const email = "member@example.test",
  password = "Local-test-only-123";
const user = { id: "member", email };
let denied = false;
const calls: string[] = [];
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:3092");
  const path = url.pathname;
  let raw = "";
  for await (const part of req) raw += part;
  const body = JSON.parse(raw || "{}");
  calls.push(path);
  if (body.refresh_token === "fixture-refresh") calls.push("refreshed");
  if (req.method === "PUT" && body.password === password)
    calls.push("password updated");
  function reply(data: unknown, status = 200) {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  }
  const session = {
    user,
    access_token: "fixture-access",
    refresh_token: "fixture-refresh",
    expires_in: body.email === "short@example.test" ? 10 : 3600,
    token_type: "bearer",
  };
  if (
    path === "/api/v1/auth/session" &&
    req.headers.authorization === "Bearer fixture-access"
  )
    return denied
      ? reply({}, 401)
      : reply({
          user,
          memberships: [
            {
              status: "active",
              workspaceStatus: "active",
              workspaceName: "Print club",
            },
            {
              status: "disabled",
              workspaceStatus: "active",
              workspaceName: "Private club",
            },
          ],
        });
  if (
    path === "/auth/v1/user" &&
    req.headers.authorization === "Bearer fixture-access"
  )
    return reply(user);
  if (
    path === "/auth/v1/token" &&
    (body.refresh_token === "fixture-refresh" ||
      body.password === password ||
      (body.auth_code === "valid" && body.code_verifier))
  )
    return reply(session);
  if (path === "/auth/v1/signup") return reply(user);
  if (
    path === "/auth/v1/verify" &&
    body.token === "123456" &&
    ["signup", "recovery"].includes(body.type)
  )
    return reply(session);
  if (["/auth/v1/logout", "/auth/v1/resend", "/auth/v1/recover"].includes(path))
    return reply({});
  reply(
    { code: "invalid_credentials", message: "Do not expose internal details" },
    400,
  );
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) =>
    fixture.listen(3092, "127.0.0.1", resolve),
  );
});
test.afterAll(() => {
  fixture.close();
  fixture.closeAllConnections();
});
async function fill(page: Page) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
}
test("signup, confirmation, session and logout", async ({ page }) => {
  await page.goto("/sign-in?step=signup");
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await fill(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Email code").fill("123456");
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page.getByText("Print club")).toBeVisible();
  await expect(page.getByText("Private club")).toHaveCount(0);
  const cookies = await page.context().cookies();
  expect(
    cookies.some(
      (c) => c.name === "bk-auth" && c.httpOnly && c.sameSite === "Lax",
    ),
  ).toBeTruthy();
  await page.reload();
  await expect(page.getByText("Print club")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText(/signed out on this device/)).toBeVisible();
  expect(
    (await page.context().cookies()).some((c) => c.name === "bk-auth"),
  ).toBeFalsy();
});
test("credentials, revoked access and origin checks", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.post("/auth", {
        data: { action: "logout" },
        headers: { Origin: "https://example.test" },
      })
    ).status(),
  ).toBe(403);
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  const login = page.getByRole("button", { name: "Sign in", exact: true });
  await login.click();
  await expect(page.getByText(/could not verify/)).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await login.click();
  await expect(page.getByText("Print club")).toBeVisible();
  denied = true;
  try {
    await page.reload();
    await expect(page.getByText(/Session expired/)).toBeVisible();
    await expect(page.getByText("Print club")).toHaveCount(0);
  } finally {
    denied = false;
  }
});
test("recovery requires valid code and never signs browser in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/sign-in?step=forgot");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send recovery code" }).click();
  await fill(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByLabel("Email code").fill("000000");
  const reset = page.getByRole("button", { name: "Reset password" });
  await reset.click();
  await expect(page.getByText(/could not verify/)).toBeVisible();
  await page.getByLabel("Email code").fill("123456");
  await reset.click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  expect(calls).toContain("/auth/v1/recover");
  expect(calls).toContain("password updated");
  expect(
    (await page.context().cookies()).some((c) => c.name === "bk-auth"),
  ).toBeFalsy();
});
test("Google PKCE round trip and cancelled callback", async ({ page }) => {
  await page.goto("/auth/callback?error=denied");
  await expect(page.getByText(/cancelled/)).toBeVisible();
  await page.route("http://127.0.0.1:3092/auth/v1/authorize**", (route) =>
    route.fulfill({
      status: 302,
      headers: { location: "http://127.0.0.1:3091/auth/callback?code=valid" },
    }),
  );
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Print club")).toBeVisible();
});

test("near expiry rotates through the SDK before API access", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("short@example.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Print club")).toBeVisible();
  expect(calls).toContain("refreshed");
});
test("reject invalid input and anonymous sessions before upstream access", async ({
  request,
}) => {
  const headers = { Origin: "http://127.0.0.1:3091" };
  const before = calls.length;
  for (const data of [
    { action: "reset", token: "123456", password: "weak", email },
    { action: "verify", token: "invalid", email },
    { action: "login", password, email: "invalid" },
  ]) {
    expect((await request.post("/auth", { headers, data })).status()).toBe(400);
  }
  const anon = await request.post("/auth", {
    headers,
    data: { action: "session" },
  });
  expect(anon.status()).toBe(401);
  expect(anon.headers()["cache-control"]).toContain("no-store");
  expect(calls.length).toBe(before);
});
