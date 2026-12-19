import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { createHash, createHmac, randomUUID } from "node:crypto";
import axe from "axe-core";
const origin = "http://127.0.0.1:3081",
  email = "member@example.test",
  password = "Link-fixture-only-123";
type Identity = {
  id: string;
  email: string;
  email_confirmed_at?: string;
  recovery_sent_at?: string;
};
type Mail = {
  url: string;
  code: string;
  token: string;
  challenge: string;
  redirect: string;
  purpose: "signup" | "recovery";
  used: boolean;
  exchanged: boolean;
  requested: string;
  unconfirmed: boolean;
};
const identities = new Map<string, Identity>(),
  links: Mail[] = [],
  secret = randomUUID();
let updates = 0,
  expired = false,
  age = 0,
  rootRedirect = false;

const permittedWorkspace = "11111111-1111-4111-8111-111111111111",
  inaccessibleWorkspace = "22222222-2222-4222-8222-222222222222",
  forbiddenWorkspace = "33333333-3333-4333-8333-333333333333",
  expiredWorkspace = "44444444-4444-4444-8444-444444444444";
function issue(method: string, identity: Identity) {
  const now = Math.floor(Date.now() / 1000),
    encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
  const content =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      sub: identity.id,
      aud: "authenticated",
      role: "authenticated",
      iss: "http://127.0.0.1:3082/auth/v1",
      iat: now,
      exp: now + 3600,
      amr: [{ method, timestamp: now - age }],
    });
  const token =
    content +
    "." +
    createHmac("sha256", secret).update(content).digest("base64url");
  identities.set(token, identity);
  return {
    user: identity,
    access_token: token,
    refresh_token: randomUUID(),
    expires_in: 3600,
    token_type: "bearer",
  };
}
const fixture = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1:3082");
  const reply = (body: unknown, status = 200) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (url.pathname === "/auth/v1/verify" && request.method === "GET") {
    const link = links.find(
      (mail) => mail.token === url.searchParams.get("token"),
    );
    let target =
      origin +
      "/?error=access_denied&error_code=otp_expired#error=access_denied";
    if (link && !link.used && !expired) {
      link.used = true;
      const redirect = new URL(link.redirect);
      if (rootRedirect) redirect.pathname = "/";
      redirect.searchParams.set("code", link.code);
      target = redirect.href;
    }
    response.writeHead(303, { Location: target });
    response.end();
    return;
  }
  let raw = "";
  for await (const chunk of request) raw += chunk;
  const body = JSON.parse(raw || "{}");
  const identity = identities.get(
    request.headers.authorization?.replace(/^Bearer /, "") ?? "",
  );
  if (
    ["/auth/v1/signup", "/auth/v1/resend", "/auth/v1/recover"].includes(
      url.pathname,
    )
  ) {
    if (body.email === "limit@example.test")
      return reply(
        { code: "over_email_send_rate_limit", message: "limited" },
        429,
      );
    const purpose = url.pathname === "/auth/v1/recover" ? "recovery" : "signup";
    const token = randomUUID();
    links.push({
      url:
        "http://127.0.0.1:3082/auth/v1/verify?" +
        new URLSearchParams({ token, type: purpose }),
      token,
      code: randomUUID(),
      challenge: body.code_challenge,
      redirect: url.searchParams.get("redirect_to") ?? origin,
      purpose,
      used: false,
      exchanged: false,
      requested: new Date().toISOString(),
      unconfirmed: body.email === "unconfirmed@example.test",
    });
    return reply(
      purpose === "signup" && url.pathname.endsWith("signup")
        ? { id: "member", email: body.email }
        : {},
    );
  }
  if (url.pathname === "/auth/v1/token") {
    if (body.password === password) {
      if (body.email === "unconfirmed@example.test")
        return reply(
          { code: "email_not_confirmed", message: "unconfirmed" },
          400,
        );
      return reply(
        issue("password", {
          id: "member",
          email,
          email_confirmed_at: "2020-01-01T00:00:00Z",
        }),
      );
    }
    const link = links.find((mail) => mail.code === body.auth_code);
    if (
      link &&
      link.used &&
      !link.exchanged &&
      body.code_verifier &&
      createHash("sha256").update(body.code_verifier).digest("base64url") ===
        link.challenge
    ) {
      link.exchanged = true;
      return reply(
        issue(link.purpose === "recovery" ? "recovery" : "email/signup", {
          id: "member",
          email,
          email_confirmed_at: link.unconfirmed
            ? new Date(Date.now() + 20).toISOString()
            : "2020-01-01T00:00:00Z",
          recovery_sent_at: link.requested,
        }),
      );
    }
  }
  if (url.pathname === "/auth/v1/user" && identity) {
    if (request.method === "PUT") updates++;
    return reply(identity);
  }
  if (url.pathname === "/auth/v1/logout") {
    if (url.searchParams.get("scope") === "global") identities.clear();
    return reply({});
  }
  if (url.pathname === "/api/v1/auth/session" && identity)
    return reply({ user: identity, memberships: [] });
  if (url.pathname === "/api/v1/workspaces" && identity)
    return reply({ items: [], nextCursor: null });
  if (url.pathname === "/api/v1/settings/account" && identity)
    return reply({ preferences: { appearance: "light", language: "en" } });
  const workspaceRoute = url.pathname.match(
    /^\/api\/v1\/workspaces\/([0-9a-f-]{36})\/(settings|discovery-sessions|overview|widgets)$/,
  );
  if (workspaceRoute && identity) {
    const [, id, resource] = workspaceRoute;
    if (id === inaccessibleWorkspace)
      return reply(
        { error: { code: "WORKSPACE_NOT_FOUND", message: "Workspace not found" } },
        404,
      );
    if (id === forbiddenWorkspace)
      return reply(
        { error: { code: "INSUFFICIENT_ROLE", message: "Forbidden" } },
        403,
      );
    if (id === expiredWorkspace)
      return reply({ error: { code: "UNAUTHORIZED" } }, 401);
    if (id === permittedWorkspace) {
      if (resource === "settings")
        return reply({
          workspace: { name: "Acme Studio" },
          profile: {
            id: permittedWorkspace,
            legalName: "Acme Studio",
            industryId: null,
            countryCode: "PK",
            timezone: "Asia/Karachi",
            revision: 1,
            profile: {},
          },
          role: "editor",
          userId: "member",
          permissions: {
            editBusiness: true,
            manageTeam: false,
            manageIntegrations: false,
            exportData: false,
            deleteWorkspace: false,
          },
        });
      if (resource === "overview")
        return reply({
          periodDays: 30,
          counts: {
            totalWidgets: 0,
            draftWidgets: 0,
            publishedWidgets: 0,
            archivedWidgets: 0,
            activeDiscoverySessions: 0,
          },
          metrics: {
            views: { current: 0, previous: 0 },
            leads: { current: 0, previous: 0 },
            conversionRate: { currentPercent: null, previousPercent: null },
          },
          recentTools: [],
          gettingStarted: {
            completedCount: 0,
            totalCount: 1,
            steps: [
              {
                id: "business_profile",
                label: "Complete business profile",
                completed: false,
              },
            ],
          },
        });
      return reply({ items: [], nextCursor: null });
    }
  }
  if (url.pathname === "/api/v1/invitations/preview" && identity)
    return reply({
      workspaceName: "Acme Studio",
      workspaceId: permittedWorkspace,
      role: "editor",
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    });
  if (url.pathname === "/api/v1/invitations/accept" && identity)
    return reply({ workspaceId: permittedWorkspace });
  return reply({ code: "invalid_credentials", message: "invalid" }, 400);
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) =>
    fixture.listen(3082, "127.0.0.1", resolve),
  );
});
test.afterAll(() => {
  fixture.close();
  fixture.closeAllConnections();
});
test.beforeEach(() => {
  links.length = 0;
  identities.clear();
  updates = 0;
  expired = false;
  age = 0;
  rootRedirect = false;
});
async function requestRecovery(page: Page, address = email) {
  await page.goto("/sign-in?step=forgot");
  await page.getByLabel("Email address").fill(address);
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
}

async function requestSignup(page: Page, query = "") {
  await page.goto("/sign-in?step=signup" + query);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
}
async function signIn(page: Page, query = "") {
  await page.goto("/sign-in" + query);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function openMail(page: Page) {
  const mail = links.at(-1);
  if (!mail) throw Error("Fixture email missing");
  await page.goto(mail.url);
  return mail;
}

test("signup shows a link holding screen, follows confirmation and never asks for a code", async ({
  page,
}) => {
  await page.goto("/sign-in?step=signup");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  expect(links.at(-1)?.redirect).toContain("/auth/callback");
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: "../../tmp/email-link-review/signup-holding.png",
    fullPage: true,
  });
  await openMail(page);
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
});

test("fresh signup with a stale workspace returnTo lands on the workspace chooser", async ({
  page,
}) => {
  await requestSignup(
    page,
    "&returnTo=" +
      encodeURIComponent("/workspaces?workspace=" + inaccessibleWorkspace),
  );
  expect(links.at(-1)?.redirect).not.toContain(inaccessibleWorkspace);
  await openMail(page);
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
  expect(page.url()).not.toContain(inaccessibleWorkspace);
  await expect(
    page.getByRole("button", { name: "Create workspace" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
});
test("fresh signup through an invitation link still reaches invitation acceptance", async ({
  page,
}) => {
  const token = "a".repeat(64);
  await requestSignup(
    page,
    "&returnTo=" + encodeURIComponent("/join?token=" + token),
  );
  expect(links.at(-1)?.redirect).toContain("%2Fjoin");
  await openMail(page);
  await expect(
    page.getByRole("heading", { name: "Join Acme Studio" }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp("/join\\?token=" + token));
  await page
    .getByRole("button", { name: "Accept invitation", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Workspace dashboard" }),
  ).toBeVisible();
  expect(page.url()).toContain(permittedWorkspace);
});

test("returning user with membership reaches the requested workspace", async ({
  page,
}) => {
  await signIn(
    page,
    "?returnTo=" +
      encodeURIComponent("/workspaces?workspace=" + permittedWorkspace),
  );
  await expect(
    page.getByRole("heading", { name: "Workspace dashboard" }),
  ).toBeVisible();
  await expect(page.getByText("Acme Studio").first()).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Workspace dashboard" }),
  ).toBeVisible();
});
test("inaccessible workspace offers the chooser on dashboard and tools without a sign-in loop", async ({
  page,
}) => {
  await signIn(
    page,
    "?returnTo=" +
      encodeURIComponent("/workspaces?workspace=" + inaccessibleWorkspace),
  );
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "isn’t available to your account",
  );
  await expect(page.getByText("You need editing access")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await page.goto("/workspaces/tools?workspace=" + inaccessibleWorkspace);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "isn’t available to your account",
  );
  await page.getByRole("link", { name: "Switch workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
  await page.goto("/workspaces?workspace=" + inaccessibleWorkspace);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "isn’t available to your account",
  );
  await page.getByRole("link", { name: "Choose a workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create workspace" }),
  ).toBeVisible();
});
test("permission and session failures are reported distinctly", async ({
  page,
}) => {
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "Your workspaces" }),
  ).toBeVisible();
  await page.goto("/workspaces?workspace=" + forbiddenWorkspace);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "Your workspace role does not allow this action",
  );
  await expect(
    page.getByRole("link", { name: "Choose a workspace" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await page.goto("/billing?workspace=" + inaccessibleWorkspace);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "isn’t available to your account",
  );
  await expect(
    page.getByRole("link", { name: "Choose a workspace" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await page.goto("/workspaces?workspace=" + expiredWorkspace);
  await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
    "Your session expired. Sign in again to continue.",
  );
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});
test("password changes only after a verified reset link; recovery never unlocks workspace", async ({
  page,
}) => {
  await requestRecovery(page);
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  expect(links.at(-1)?.redirect).toContain("/auth/recovery/callback");
  await openMail(page);
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "bk-auth",
    ),
  ).toBe(false);
  expect((await page.request.get("/api/workspaces")).status()).toBe(401);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await expect(page.getByLabel("Email address")).toHaveCount(0);
  await expect(page.getByLabel("Email code")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 850 });
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: "../../tmp/email-link-review/verified-reset.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  expect(updates).toBe(1);
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "bk-auth" || cookie.name === "bk-recovery",
    ),
  ).toBe(false);
  expect(
    (
      await page.request.post("/auth", {
        headers: { Origin: origin },
        data: { action: "reset", password },
      })
    ).status(),
  ).toBe(403);
});
test("direct reset URLs and unconfirmed accounts cannot change passwords", async ({
  page,
}) => {
  await page.goto("/reset-password");
  await expect(
    page.getByRole("heading", { name: "Reset link required" }),
  ).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveCount(0);
  expect(
    (
      await page.request.post("/auth", {
        headers: { Origin: origin },
        data: { action: "reset", password, email },
      })
    ).status(),
  ).toBe(403);
  await requestRecovery(page, "unconfirmed@example.test");
  await openMail(page);
  await expect(
    page.getByText(/Confirm your signup email before requesting/),
  ).toBeVisible();
  expect(updates).toBe(0);
  expect((await page.request.get("/api/workspaces")).status()).toBe(401);
});
test("normal login cookies cannot masquerade as recovery authorization", async ({
  page,
}) => {
  expect(
    (
      await page.request.post("/auth", {
        headers: { Origin: origin },
        data: { action: "login", email, password },
      })
    ).status(),
  ).toBe(200);
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === "bk-auth",
  );
  if (!cookie) throw Error("Expected session cookie");
  await page.context().addCookies([{ ...cookie, name: "bk-recovery" }]);
  expect(
    (
      await page.request.post("/auth", {
        headers: { Origin: origin },
        data: { action: "reset", password },
      })
    ).status(),
  ).toBe(403);
  expect(updates).toBe(0);
});
test("expired recovery proofs and reused email links fail safely", async ({
  page,
}) => {
  age = 601;
  await requestRecovery(page);
  await openMail(page);
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
  expect(updates).toBe(0);
  age = 0;
  await requestRecovery(page);
  const mail = await openMail(page);
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  await page.goto(mail.url);
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
});
test("legacy root code URLs safely route recovery and strip expired-link errors", async ({
  page,
}) => {
  rootRedirect = true;
  await requestRecovery(page);
  await openMail(page);
  await expect(page.getByLabel("New password", { exact: true })).toBeVisible();
  await page.goto(
    "/?error=access_denied&error_code=otp_expired&error_description=private#error=access_denied",
  );
  await expect(
    page.getByText(/invalid, expired or already used/),
  ).toBeVisible();
  expect(page.url()).not.toContain("error_description");
  await expect(page).toHaveURL(
    "http://127.0.0.1:3081/sign-in?step=link-invalid",
  );
});
