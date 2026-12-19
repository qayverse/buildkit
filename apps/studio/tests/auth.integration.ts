import { test, expect, type Page } from "@playwright/test";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import axe from "axe-core";
import { readWorkspaceBody } from "../src/app/api/workspaces/transport";
const email = "member@example.test",
  password = "Local-test-only-123";
const user = {
  id: "member",
  email,
  email_confirmed_at: "2020-01-01T00:00:00Z",
};
let denied = false;
let mismatch = false,
  unavailable = false,
  revokedCode = false;
test.beforeEach(() => {
  calls.length = 0;
  fixtureMails.length = 0;
  linkIdentities.clear();
  denied = false;
  mismatch = false;
  unavailable = false;
  revokedCode = false;
});
type FixtureMail = {
  token: string;
  code: string;
  purpose: string;
  challenge: string;
  redirect: string;
  visited: boolean;
  exchanged: boolean;
  requested: string;
};
const fixtureMails: FixtureMail[] = [];
const linkIdentities = new Map<
  string,
  typeof user & { recovery_sent_at?: string }
>();
const signingSecret = randomUUID();
function captureMail(body: Record<string, string>, url: URL, purpose: string) {
  fixtureMails.push({
    token: randomUUID(),
    code: randomUUID(),
    purpose,
    challenge: body.code_challenge,
    redirect: url.searchParams.get("redirect_to") ?? "http://127.0.0.1:3091/",
    visited: false,
    exchanged: false,
    requested: new Date().toISOString(),
  });
}
function linkedSession(mail: FixtureMail) {
  const now = Math.floor(Date.now() / 1000),
    encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
  const content =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: user.id,
      iss: "http://127.0.0.1:3092/auth/v1",
      aud: "authenticated",
      role: "authenticated",
      iat: now,
      exp: now + 3600,
      amr: [
        {
          method: mail.purpose === "recovery" ? "recovery" : "email/signup",
          timestamp: now,
        },
      ],
    });
  const access =
    content +
    "." +
    createHmac("sha256", signingSecret).update(content).digest("base64url");
  const identity = { ...user, recovery_sent_at: mail.requested };
  linkIdentities.set(access, identity);
  return {
    user: identity,
    access_token: access,
    refresh_token: "fixture-refresh",
    expires_in: 3600,
    token_type: "bearer",
  };
}
async function openFixtureMail(page: Page) {
  const mail = fixtureMails.at(-1);
  if (!mail) throw Error("Expected fixture email link");
  const target =
    "http://127.0.0.1:3092/auth/v1/verify?" +
    new URLSearchParams({ token: mail.token, type: mail.purpose });
  await page.goto(target);
  return target;
}
let challenge = "";
const calls: string[] = [];
const fixture = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1:3092");
  const path = url.pathname;
  if (path === "/auth/v1/verify" && req.method === "GET") {
    const mail = fixtureMails.find(
      (entry) => entry.token === url.searchParams.get("token"),
    );
    let destination =
      "http://127.0.0.1:3091/?error=access_denied&error_code=otp_expired";
    if (mail && !mail.visited && !revokedCode) {
      mail.visited = true;
      const target = new URL(mail.redirect);
      target.searchParams.set("code", mail.code);
      destination = target.href;
    }
    res.writeHead(303, { Location: destination });
    res.end();
    return;
  }

  if (path === "/auth/v1/authorize") {
    const callback = "http://127.0.0.1:3091/auth/callback";
    challenge = url.searchParams.get("code_challenge") ?? "";
    if (
      url.searchParams.get("provider") !== "google" ||
      url.searchParams.get("redirect_to") !== callback ||
      !challenge
    ) {
      res.writeHead(400);
      res.end();
      return;
    }
    res.writeHead(302, { Location: callback + "?code=valid" });
    res.end();
    return;
  }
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
  const linkedIdentity = linkIdentities.get(
    req.headers.authorization?.replace(/^Bearer /, "") ?? "",
  );
  if (path === "/auth/v1/user" && linkedIdentity) return reply(linkedIdentity);
  if (path === "/api/v1/auth/session" && linkedIdentity)
    req.headers.authorization = "Bearer fixture-access";
  if (path === "/auth/v1/token" && body.auth_code) {
    const mail = fixtureMails.find((entry) => entry.code === body.auth_code);
    if (
      mail &&
      mail.visited &&
      !mail.exchanged &&
      body.code_verifier &&
      createHash("sha256").update(body.code_verifier).digest("base64url") ===
        mail.challenge
    ) {
      mail.exchanged = true;
      return reply(linkedSession(mail));
    }
  }
  if (path === "/api/v1/workspaces")
    return reply({
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Print club",
          status: "active",
        },
      ],
      nextCursor: null,
    });
  if (path === "/api/v1/settings/account")
    return reply({ preferences: { language: "en", appearance: "light" } });
  if (path === "/api/v1/auth/session" && unavailable) return reply({}, 503);
  if (path === "/auth/v1/resend" && body.email === "limit@example.test")
    return reply(
      { code: "over_email_send_rate_limit", message: "limited" },
      429,
    );
  if (path === "/auth/v1/verify" && revokedCode)
    return reply({ code: "otp_expired", message: "expired" }, 403);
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
          user: mismatch ? { id: "someone-else", email } : user,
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
      (body.auth_code === "valid" &&
        body.code_verifier &&
        createHash("sha256").update(body.code_verifier).digest("base64url") ===
          challenge))
  )
    return reply(session);
  if (path === "/auth/v1/signup") {
    captureMail(body, url, "signup");
    return reply(user);
  }
  if (
    path === "/auth/v1/verify" &&
    body.token === "123456" &&
    ["signup", "recovery"].includes(body.type)
  ) {
    revokedCode = true;
    return reply(session);
  }
  if (
    ["/auth/v1/logout", "/auth/v1/resend", "/auth/v1/recover"].includes(path)
  ) {
    if (path !== "/auth/v1/logout")
      captureMail(
        body,
        url,
        path === "/auth/v1/recover" ? "recovery" : "signup",
      );
    return reply({});
  }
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
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
}
test("signup, confirmation, session and logout", async ({ page }) => {
  await page.goto("/sign-in?step=signup");
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]),
    ),
  ).toEqual([]);
  await fill(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  await openFixtureMail(page);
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
  await page.goto("/account");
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
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    expect(
      (await page.context().cookies()).some(
        (cookie) => cookie.name === "bk-auth",
      ),
    ).toBe(false);
    await expect(page.getByText("Print club")).toHaveCount(0);
  } finally {
    denied = false;
  }
});
test("recovery requires a verified link and never signs browser in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/sign-in?step=forgot");
  await page.getByLabel("Email address").fill(email);
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  const invalidProof = await page.request.post("/auth", {
    headers: { Origin: "http://127.0.0.1:3091" },
    data: { action: "reset", password, email, token: "000000" },
  });
  expect(invalidProof.status()).toBe(403);
  expect(calls).not.toContain("password updated");
  await openFixtureMail(page);
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByLabel("New password", { exact: true })).toBeFocused();
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  expect(calls).toContain("/auth/v1/recover");
  expect(calls).toContain("password updated");
  expect(
    (await page.context().cookies()).some((c) => c.name === "bk-auth"),
  ).toBeFalsy();
});
test("Google stays disabled with accessible V2 tooltip and server rejection", async ({
  page,
}) => {
  await page.goto("/auth/callback?error=denied");
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeDisabled();
  const hint = page.getByRole("group", { name: "Google sign-in availability" });
  await hint.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Coming in V2");
  await hint.focus();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).not.toBeVisible();
  const before = calls.length;
  const response = await page.request.post("/auth", {
    headers: { Origin: "http://127.0.0.1:3091" },
    data: { action: "google" },
  });
  expect(response.status()).toBe(403);
  expect((await response.json()).message).toContain("V2");
  expect(calls.length).toBe(before);
  await expect(page.getByRole("link", { name: "Check session" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("link", { name: "Continue to workspace" }),
  ).toHaveCount(0);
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
    expect((await request.post("/auth", { headers, data })).status()).toBe(
      data.action === "reset" ? 403 : 400,
    );
  }
  const anon = await request.post("/auth", {
    headers,
    data: { action: "session" },
  });
  expect(anon.status()).toBe(401);
  expect(anon.headers()["cache-control"]).toContain("no-store");
  expect(calls.length).toBe(before);
});

test("resend handles throttling, expired and reused links", async ({
  page,
}) => {
  await page.goto("/sign-in?step=verify");
  const send = page.getByRole("button", {
    name: "Send confirmation link",
    exact: true,
  });
  await page.getByLabel("Email address").fill("limit@example.test");
  await send.click();
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await send.click();
  await expect(page.getByText(/new email link/)).toBeVisible();
  revokedCode = true;
  await openFixtureMail(page);
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
  revokedCode = false;
  await page.goto("/sign-in?step=verify");
  await page.getByLabel("Email address").fill(email);
  await send.click();
  await expect(page.getByText(/new email link/)).toBeVisible();
  const usedLink = await openFixtureMail(page);
  await expect(page.getByText("Print club")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText(/signed out on this device/)).toBeVisible();
  await page.goto(usedLink);
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
});

test("password mismatch and duplicate form submission", async ({ page }) => {
  await page.goto("/sign-in?step=signup");
  await fill(page);
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill(password + "!");
  const submit = page.getByRole("button", { name: "Create account" });
  await submit.click();
  await expect(page.getByText(/don.t match/)).toBeVisible();
  expect(calls).toHaveLength(0);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await submit.dblclick();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  expect(calls.filter((p) => p === "/auth/v1/signup")).toHaveLength(1);
});
test("API outage and mismatched identity fail closed, retry recovers", async ({
  page,
}) => {
  unavailable = true;
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const failure = page.getByRole("heading", {
    name: "Account service unavailable",
  });
  await expect(failure).toBeVisible();
  await expect(page.locator(".availability-card")).toBeVisible();
  await expect(page.getByText("Reference: BK-AUTH-002")).toBeVisible();
  unavailable = false;
  mismatch = true;
  const retry = page.getByRole("link", { name: "Try again" });
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/workspaces") && r.status() === 503,
  );
  await retry.click();
  await response;
  await expect(failure).toBeVisible();
  await expect(page.getByText("Print club")).toHaveCount(0);
  mismatch = false;
  await retry.click();
  await expect(page.getByText("Print club")).toBeVisible();
});
test("invalid OAuth code cannot redirect off site", async ({ page }) => {
  await page.goto("/auth/callback?code=invalid&next=https://example.test");
  await expect(page).toHaveURL(
    "http://127.0.0.1:3091/sign-in?step=link-invalid",
  );
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
});
test("auth forms support keyboard, RTL, narrow layouts and axe", async ({
  page,
}) => {
  for (const step of ["login", "signup", "verify", "forgot", "reset"]) {
    await page.goto("/sign-in?step=" + step);
    if (step === "reset")
      await expect(page).toHaveURL("http://127.0.0.1:3091/reset-password");
    await page.addScriptTag({ content: axe.source });
    if (step === "reset")
      await expect(
        page.getByRole("heading", { name: "Reset link required" }),
      ).toBeVisible();
    else await expect(page.getByLabel("Email address")).toBeEnabled();
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => {
      document.documentElement.dir = "rtl";
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    expect(
      await page.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [
          v.id,
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ]),
      ),
    ).toEqual([]);
    if (step === "reset") {
      await page
        .getByRole("link", { name: "Request a new reset link" })
        .focus();
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("link", { name: "Back to sign in" }),
      ).toBeFocused();
    } else {
      await page.getByLabel("Email address").focus();
      await page.keyboard.press("Tab");
      await expect(page.locator("form :focus")).toHaveCount(1);
    }
  }
});
test("concurrent session checks and bounded inputs", async ({ request }) => {
  const headers = { Origin: "http://127.0.0.1:3091" };
  const post = (data: object) => request.post("/auth", { headers, data });
  expect(
    (
      await post({ action: "login", password, email: "short@example.test" })
    ).status(),
  ).toBe(200);
  const results = await Promise.all([
    post({ action: "session" }),
    post({ action: "session" }),
  ]);
  for (const result of results) {
    expect(result.status()).toBe(200);
    expect(await result.json()).toEqual({
      account: { email, workspaces: ["Print club"] },
    });
  }
  expect(calls).toContain("refreshed");
  expect(
    (
      await post({ action: "login", password: "x".repeat(4200), email })
    ).status(),
  ).toBe(413);
  expect(
    (await request.post("/auth", { headers, data: "plain" })).status(),
  ).toBe(415);
});

test("discovery proxy protects sessions, workspace paths and revisions", async ({
  request,
}) => {
  const origin = "http://127.0.0.1:3091";
  const id = "11111111-1111-4111-8111-111111111111";
  const base = "/api/workspaces/" + id + "/discovery-sessions";
  expect((await request.get(base)).status()).toBe(401);
  expect(
    (
      await request.get("/api/workspaces/not-valid/discovery-sessions")
    ).status(),
  ).toBe(404);
  const login = await request.post("/auth", {
    headers: { Origin: origin },
    data: { action: "login", email, password },
  });
  expect(login.status()).toBe(200);
  const previous = calls.length;
  expect(
    (
      await request.patch(base + "/" + id, {
        headers: { Origin: origin },
        data: { answers: {} },
      })
    ).status(),
  ).toBe(428);
  expect(
    (
      await request.post(base, {
        headers: { Origin: "https://example.test" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post(base, {
        headers: { Origin: origin },
        data: { value: "a".repeat(33000) },
      })
    ).status(),
  ).toBe(413);
  expect(
    (
      await request.post(base + "/" + id + "/publish", {
        headers: { Origin: origin },
        data: {},
      })
    ).status(),
  ).toBe(404);
  expect(calls.length).toBe(previous);
});

test("workspace JSON boundary handles streamed bodies and enforces the byte limit", async () => {
  const stream = (value: string) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(value));
        controller.close();
      },
    });
  const validInput = {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: stream('{"name":"Studio"}'),
    duplex: "half",
  };
  const accepted = await readWorkspaceBody(
    new Request("http://127.0.0.1/workspaces", validInput),
  );
  expect("value" in accepted && accepted.value.name).toBe("Studio");
  const largeInput = {
    ...validInput,
    body: stream(JSON.stringify({ value: "x".repeat(33000) })),
  };
  const denied = await readWorkspaceBody(
    new Request("http://127.0.0.1/workspaces", largeInput),
  );
  expect("error" in denied && denied.error.status).toBe(413);
  const invalid = await readWorkspaceBody(
    new Request("http://127.0.0.1/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "[]",
    }),
  );
  expect("error" in invalid && invalid.error.status).toBe(400);
});

test("inline validation focuses invalid fields and independent password eyes preserve values", async ({
  page,
}) => {
  await page.goto("/sign-in?step=signup");
  const submit = page.getByRole("button", {
    name: "Create account",
    exact: true,
  });
  await submit.click();
  const emailField = page.getByLabel("Email address");
  await expect(emailField).toBeFocused();
  await expect(emailField).toHaveAttribute("aria-invalid", "true");
  await emailField.fill("invalid");
  await submit.click();
  await expect(page.getByText(/Enter a valid email/)).toBeVisible();
  await fill(page);
  const first = page.getByLabel("New password", { exact: true });
  const confirm = page.getByLabel("Confirm password", { exact: true });
  await page
    .getByRole("button", { name: "Show new password", exact: true })
    .click();
  await expect(first).toHaveAttribute("type", "text");
  await expect(first).toHaveValue(password);
  await expect(confirm).toHaveAttribute("type", "password");
  await page
    .getByRole("button", { name: "Show confirm password", exact: true })
    .click();
  await expect(confirm).toHaveAttribute("type", "text");
  await page
    .getByRole("button", { name: "Hide new password", exact: true })
    .click();
  await expect(first).toHaveAttribute("type", "password");
  await confirm.fill(password + "!");
  await submit.click();
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/Passwords don.t match/)).toBeVisible();
  expect(calls).toHaveLength(0);
  await confirm.fill(password);
  await expect(confirm).toHaveAttribute("aria-invalid", "false");
  await page
    .getByRole("button", { name: "Hide confirm password", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({
    path: "../../tmp/auth-review/signup.png",
    fullPage: true,
  });
});

test("private deep links automatically resume after login and signed-in sign-in redirects", async ({
  page,
}) => {
  const response = await page.goto("/account?view=session");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(
    "http://127.0.0.1:3091/workspaces/settings?tab=personal",
  );
  await expect(
    page.getByRole("heading", { name: "Personal settings" }),
  ).toBeVisible();
  await expect(page.getByText("Private club")).toHaveCount(0);
  const workspace = "11111111-1111-4111-8111-111111111111";
  await page.goto("/account?workspace=" + workspace);
  await expect(page).toHaveURL(
    "http://127.0.0.1:3091/workspaces/settings?tab=personal&workspace=" +
      workspace,
  );
  for (const step of ["login", "signup", "account"]) {
    await page.goto("/sign-in?step=" + step);
    await expect(page).toHaveURL("http://127.0.0.1:3091/workspaces");
    await expect(page.getByText("Print club", { exact: true })).toBeVisible();
  }
});

test("return destinations reject external URLs, traversal and auth loops", async ({
  request,
}) => {
  const headers = { Origin: "http://127.0.0.1:3091" };
  for (const returnTo of [
    "https://example.test",
    "//example.test",
    "/\\example.test",
    "/sign-in",
    "/workspaces/../../sign-in",
    "/workspaces\nLocation:bad",
    "/" + "a".repeat(2100),
  ]) {
    const result = await request.post("/auth", {
      headers,
      data: { action: "login", email, password, returnTo },
    });
    expect(result.status()).toBe(200);
    expect(await result.json()).toEqual({ redirect: "/workspaces" });
    const navigation = await request.get(
      "/sign-in?returnTo=" + encodeURIComponent(returnTo),
      { maxRedirects: 0 },
    );
    expect(navigation.status()).toBe(303);
    expect(
      new URL(navigation.headers().location, "http://127.0.0.1:3091").href,
    ).toBe("http://127.0.0.1:3091/workspaces");
  }
});

test("forged cookies never unlock private pages and public resources stay public", async ({
  page,
  request,
}) => {
  await page
    .context()
    .addCookies([
      { name: "bk-auth", value: "forged", url: "http://127.0.0.1:3091" },
    ]);
  await page.goto("/workspaces");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "bk-auth",
    ),
  ).toBe(false);
  for (const route of [
    "/workspaces/tools",
    "/onboarding",
    "/publishing",
    "/billing",
    "/admin",
    "/join?token=test",
    "/builder",
    "/settings",
  ]) {
    const result = await request.get(route, { maxRedirects: 0 });
    expect(result.status()).toBe(303);
    expect(
      new URL(result.headers().location, "http://127.0.0.1:3091").pathname,
    ).toBe("/sign-in");
  }
  const publicResult = await request.get("/horizon.svg", { maxRedirects: 0 });
  expect(publicResult.status()).toBe(200);
  expect(publicResult.headers().location).toBeUndefined();
});

test("loopback aliases accept the configured port and reject foreign origins", async ({
  request,
}) => {
  for (const [origin, status] of [
    ["http://localhost:3091", 200],
    ["http://127.0.0.1:3091", 200],
    ["http://localhost:3099", 403],
    ["https://localhost:3091", 403],
    ["https://example.test", 403],
    ["null", 403],
  ] as const) {
    const response = await request.post("/auth", {
      headers: { Origin: origin },
      data: { action: "logout" },
    });
    expect(response.status(), origin).toBe(status);
  }
});

test("callback preserves the validated loopback alias and rejects foreign hosts", async ({
  request,
}) => {
  const response = await request.get("/auth/callback?error=denied", {
    headers: { Host: "localhost:3091" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  const destination = new URL(
    response.headers().location,
    "http://localhost:3091",
  );
  expect(destination.origin).toBe("http://localhost:3091");
  expect(destination.pathname).toBe("/sign-in");
  expect(destination.searchParams.get("step")).toBe("link-invalid");
  const foreign = await request.get("/auth/callback?error=denied", {
    headers: { Host: "example.test" },
    maxRedirects: 0,
  });
  expect(foreign.status()).toBe(403);
});

test("restored page aliases and nested tool actions require authentication", async ({
  request,
}) => {
  const id = "11111111-1111-4111-8111-111111111111";
  for (const path of [
    "/overview",
    "/viewplans",
    "/billings",
    "/tools/" + id,
    ...["edit", "preview", "publish"].map(
      (action) => "/tools/" + id + "/" + action,
    ),
  ]) {
    const response = await request.get(path + "?workspace=" + id, {
      maxRedirects: 0,
    });
    expect(response.status(), path).toBe(303);
    expect(new URL(response.headers().location, response.url()).pathname).toBe(
      "/sign-in",
    );
  }
});
