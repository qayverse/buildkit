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
