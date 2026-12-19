import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import axe from "axe-core";
import type {
  DiscoverySessionDto,
  WidgetDraftDto,
  WorkspaceOverviewDto,
} from "../src/app/cloud/contracts";

// Loopback upstream fixtures exercise the real Next routes and Supabase SDK.
// They verify transport/UI contracts, not hosted PostgreSQL or RLS.
const workspaceId = "11111111-1111-4111-8111-111111111111";
const otherWorkspaceId = "22222222-2222-4222-8222-222222222222";
const user = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "member@example.test",
};
const root = `/api/v1/workspaces/${workspaceId}`;
let sessions: DiscoverySessionDto[] = [];
let widgets: WidgetDraftDto[] = [];
let calls: string[] = [];
let saveFailure = 0;
let unavailable = false;
let denied = false;
let lostCompletion = false;
let analyst = false;
let emptyMemberships = false;
let completions = 0;
let profileRevision = 1;
let legalName = "Real Print Club";
let secondPage = false;
let guardUnavailable = false;
let guardLimited = false;
let shortLogin = false;
let refreshes = 0;
const catalogue = [
  {
    id: "printing-quote",
    title: "Printing quote",
    description: "A printing estimate",
    version: "1",
    goal: "quote",
    industryIds: ["printing"],
    unit: "copies",
    defaultCurrency: "USD",
  },
];
function profile() {
  return {
    id: workspaceId,
    legalName,
    industryId: "printing",
    countryCode: null,
    timezone: "UTC",
    profile: {},
    revision: profileRevision,
    updatedAt: new Date().toISOString(),
  };
}
const fixture = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1:3092");
    const path = url.pathname;
    let raw = "";
    for await (const part of req) raw += part;
    const body = JSON.parse(raw || "{}");
    const reply = (
      data: unknown,
      status = 200,
      headers: Record<string, string> = {},
    ) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(JSON.stringify(data));
    };
    calls.push(`${req.method} ${path}${url.search}`);
    if (path === "/auth/v1/token") {
      if (body.refresh_token) refreshes++;
      const expires = shortLogin && body.password ? 10 : 3600;
      shortLogin = false;
      return reply({
        user,
        access_token: "cloud-access",
        refresh_token: "cloud-refresh",
        expires_in: expires,
        token_type: "bearer",
      });
    }
    if (path === "/auth/v1/user")
      return req.headers.authorization === "Bearer cloud-access"
        ? reply(user)
        : reply({ code: "bad_jwt", message: "Invalid session" }, 401);
    if (path === "/auth/v1/logout") return reply({});
    if (req.headers.authorization !== "Bearer cloud-access")
      return reply({}, 401);
    if (path === "/api/v1/auth/session" && guardLimited)
      return reply({}, 429, { "Retry-After": "3" });
    if (path === "/api/v1/auth/session" && guardUnavailable)
      return reply({}, 503);
    if (path === "/api/v1/auth/session")
      return denied
        ? reply({}, 401)
        : reply({
            user,
            expiresAt: new Date(Date.now() + 3600000).toISOString(),
            memberships: emptyMemberships
              ? []
              : [
                  {
                    id: workspaceId,
                    workspaceId,
                    workspaceName: "Print Club",
                    workspaceSlug: "print-club",
                    workspaceStatus: "active",
                    role: analyst ? "analyst" : "owner",
                    status: "active",
                  },
                ],
          });
    if (path.includes(otherWorkspaceId))
      return reply(
        { error: { code: "NOT_FOUND", message: "Workspace not found" } },
        404,
      );
    if (unavailable)
      return reply({ internalSecret: "never display upstream internals" }, 503);
    if (path === "/api/v1/workspaces" && req.method === "POST") {
      emptyMemberships = false;
      return reply(
        { id: workspaceId, name: body.name, slug: body.slug, status: "active" },
        201,
      );
    }
    if (path === "/api/v1/templates") return reply({ items: catalogue });
    if (path === `${root}/profile`) {
      if (req.method === "PATCH") {
        if (req.headers["if-match"] !== `"${profileRevision}"`)
          return reply({}, 409);
        legalName = body.legalName;
        profileRevision++;
      }
      return reply(profile(), 200, { ETag: `"${profileRevision}"` });
    }
    if (path === `${root}/usage`)
      return reply({
        planTier: "free",
        widgets: {
          used: widgets.length,
          limit: 10,
          remaining: 10 - widgets.length,
        },
        aiCredits: { used: 0, limit: 5, remaining: 5 },
        submissions: { used: 0, limit: 100, remaining: 100 },
      });
    if (path === `${root}/overview`) {
      const overview: WorkspaceOverviewDto = {
        periodDays: Number(url.searchParams.get("days") ?? 30),
        counts: {
          totalWidgets: widgets.length,
          draftWidgets: widgets.length,
          publishedWidgets: 0,
          archivedWidgets: 0,
          activeDiscoverySessions: sessions.filter(
            (s) => s.status === "in_progress",
          ).length,
        },
        metrics: {
          views: {
            current: url.searchParams.get("days") === "7" ? 12 : 100,
            previous: 50,
            changePercent: 100,
          },
          leads: { current: 10, previous: 5, changePercent: 100 },
          conversionRate: { currentPercent: 10, previousPercent: 10 },
        },
        recentTools: widgets.map((w) => ({ ...w, views: 100, leads: 10 })),
        gettingStarted: {
          completedCount: widgets.length ? 3 : 0,
          totalCount: 4,
          steps: [
            {
              id: "save_draft",
              label: "Save a draft",
              completed: widgets.length > 0,
            },
          ],
        },
      };
      return reply(overview);
    }
    if (path === `${root}/widgets`) {
      if (url.searchParams.get("cursor"))
        return reply({
          items: [
            { ...widgets[0], id: randomUUID(), name: "Second page tool" },
          ],
          nextCursor: null,
        });
      return reply({
        items: widgets.filter(
          (w) =>
            !url.searchParams.get("q") ||
            w.name.includes(url.searchParams.get("q") ?? ""),
        ),
        nextCursor: secondPage ? "page-2" : null,
      });
    }
    if (path.includes("/widgets/") && req.method === "DELETE") {
      const widget = widgets.find((w) => path.endsWith(w.id));
      if (!widget || req.headers["if-match"] !== `"${widget.revision}"`)
        return reply({}, 409);
      widgets = widgets.filter((w) => w.id !== widget.id);
      return reply({ deleted: true, id: widget.id });
    }
    if (path.endsWith("/simulate"))
      return reply({
        isSample: true,
        sideEffectsRecorded: false,
        currency: "USD",
        total: Number(body.inputs.quantity) * 0.2 + 10,
        subtotal: 30,
        rangeMin: null,
        rangeMax: null,
        breakdown: [],
        validationErrors: [],
        visibleFieldIds: ["quantity"],
        visibleSectionIds: [],
        derivedValues: {},
        decisions: [],
      });
    if (path === `${root}/discovery-sessions` && req.method === "GET")
      return reply({ items: sessions });
    if (path === `${root}/discovery-sessions` && req.method === "POST") {
      const session: DiscoverySessionDto = {
        id: randomUUID(),
        workspaceId,
        status: "in_progress",
        industryId: body.industryId,
        graphVersion: "1",
        answers: body.answers,
        recommendedTemplateId: "printing-quote",
        rateCardUploadRequested: false,
        completedWidgetId: null,
        revision: 1,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        updatedAt: new Date().toISOString(),
        graph: {
          graphVersion: "1",
          nextQuestions: [],
          skippedQuestionIds: [],
          prefilledFromProfile: {},
          answeredCount: 0,
          remainingCount: 0,
          readyToRecommend: true,
        },
        recommendations: [],
      };
      sessions.unshift(session);
      return reply(session, 201, { ETag: '"1"' });
    }
    const current = sessions.find((s) => path.includes(s.id));
    if (current) {
      if (req.method === "GET")
        return reply(current, 200, { ETag: `"${current.revision}"` });
      if (saveFailure) {
        const status = saveFailure;
        saveFailure = 0;
        return reply({}, status, status === 429 ? { "Retry-After": "3" } : {});
      }
      if (analyst) return reply({}, 403);
      if (req.headers["if-match"] !== `"${current.revision}"`)
        return reply({}, 409);
      if (path.endsWith("/complete")) {
        if (current.status === "completed") return reply({}, 409);
        current.status = "completed";
        current.revision++;
        const widget: WidgetDraftDto = {
          id: randomUUID(),
          workspaceId,
          name: body.widgetName,
          slug: body.widgetSlug,
          templateId: body.templateId,
          templateVersion: "1",
          status: "draft",
          config: { onboardingAnswers: current.answers },
          revision: 1,
          updatedAt: new Date().toISOString(),
        };
        widgets.unshift(widget);
        current.completedWidgetId = widget.id;
        completions++;
        if (lostCompletion) return reply({}, 503);
        return reply({ session: current, profile: profile(), widget });
      }
      current.answers = { ...current.answers, ...body.answers };
      current.revision++;
      return reply(current, 200, { ETag: `"${current.revision}"` });
    }
    return reply({}, 404);
  } catch {
    res.writeHead(500);
    res.end();
  }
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
test.beforeEach(() => {
  sessions = [];
  widgets = [];
  calls = [];
  saveFailure = 0;
  unavailable = false;
  denied = false;
  lostCompletion = false;
  analyst = false;
  emptyMemberships = false;
  completions = 0;
  profileRevision = 1;
  legalName = "Real Print Club";
  secondPage = false;
  guardUnavailable = false;
  guardLimited = false;
  shortLogin = false;
  refreshes = 0;
});
async function login(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(user.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Fixture-password-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your account" }),
  ).toBeVisible();
  await expect(page.getByText("Print Club", { exact: true })).toBeVisible();
}
async function openSetup(page: Page) {
  await page.goto(`/create?workspace=${workspaceId}`);
  await expect(page.getByLabel("Business name")).toHaveValue(legalName);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText("Progress saved in database", { exact: true }),
  ).toBeVisible();
}
async function review(page: Page) {
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Tool name").fill("Database quote");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Try it as a customer" }),
  ).toBeVisible();
}

test("real proxy and SDK: resume database progress, complete once, reload library and simulate", async ({
  page,
}) => {
  await login(page);
  await page
    .getByRole("link", { name: "Continue to workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  await openSetup(page);
  const savedUrl = page.url();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "What do customers need?" }),
  ).toBeVisible();
  expect(page.url()).toBe(savedUrl);
  await review(page);
  await page
    .getByRole("button", { name: "Save draft", exact: true })
    .dblclick();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  expect(completions).toBe(1);
  expect(widgets).toHaveLength(1);
  await page.getByRole("button", { name: "My tools", exact: true }).click();
  await page
    .getByRole("button", { name: "Database quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test saved draft", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$30.00");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "My tools", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Database quote", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("buildkit.studio.local.1")),
  ).toBeNull();
});

test("failed autosave preserves edits, stops retries and stale revision is not overwritten", async ({
  page,
}) => {
  await login(page);
  await openSetup(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText("Progress saved in database", { exact: true }),
  ).toBeVisible();
  const oldAnswers = structuredClone(sessions[0].answers);
  sessions[0].revision++;
  await page.getByLabel("Tool name").fill("Unsaved conflict name");
  await expect(page.locator(".cloud-save-error [role=alert]")).toContainText(
    "record changed",
  );
  await expect(page.getByLabel("Tool name")).toHaveValue(
    "Unsaved conflict name",
  );
  expect(sessions[0].answers).toEqual(oldAnswers);
  expect(widgets).toHaveLength(0);
  await page.getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByLabel("Tool name")).toHaveValue("Printing quote");
});

test("lost completion response is reconciled without a duplicate widget", async ({
  page,
}) => {
  await login(page);
  await openSetup(page);
  await review(page);
  lostCompletion = true;
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  expect(completions).toBe(1);
  expect(widgets).toHaveLength(1);
});

test("proxy enforces authentication, CSRF, allowlist, body limits, revisions and tenant denial", async ({
  page,
  request,
}) => {
  const proxy = `/api/backend/workspaces/${workspaceId}`;
  expect((await request.get(`${proxy}/overview`)).status()).toBe(401);
  expect((await request.get("/api/backend/private/secrets")).status()).toBe(
    404,
  );
  expect(
    (
      await request.post("/api/backend/workspaces", {
        data: {},
        headers: { Origin: "https://foreign.test" },
      })
    ).status(),
  ).toBe(403);
  await login(page);
  expect(
    (
      await page.request.get(
        `/api/backend/workspaces/${otherWorkspaceId}/overview`,
      )
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.patch(`${proxy}/profile`, {
        data: {},
        headers: { Origin: "http://127.0.0.1:3091", "If-Match": "*" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await page.request.post(`${proxy}/discovery-sessions`, {
        data: { answers: { huge: "x".repeat(17000) } },
        headers: { Origin: "http://127.0.0.1:3091" },
      })
    ).status(),
  ).toBe(413);
  await page.goto(`/?workspace=${otherWorkspaceId}`);
  await expect(
    page.getByRole("heading", { name: "Workspace access unavailable" }),
  ).toBeVisible();
  expect(
    calls.some((call) => call.includes(`${otherWorkspaceId}/widgets`)),
  ).toBe(false);
  denied = true;
  await page.goto("/");
  await expect(page).toHaveURL("http://127.0.0.1:3091/sign-in");
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true }),
  ).toBeVisible();
});

test("page proxy redirects anonymous and malformed-cookie visits before rendering", async ({
  page,
  request,
}) => {
  for (const path of [
    "/",
    "/create",
    "/onboarding",
    "/create?next=https://foreign.test",
  ]) {
    const result = await request.get(path, { maxRedirects: 0 });
    expect(result.status()).toBe(307);
    expect(new URL(result.headers().location, result.url()).href).toBe(
      "http://127.0.0.1:3091/sign-in",
    );
    expect(result.headers()["cache-control"]).toContain("no-store");
  }
  for (const path of ["/sign-in", "/preview", "/ui-kit"])
    expect((await request.get(path, { maxRedirects: 0 })).status()).toBe(200);
  const apiResult = await request.get("/api/backend/auth/session", {
    maxRedirects: 0,
  });
  expect(apiResult.status()).toBe(401);
  expect(apiResult.headers()["content-type"]).toContain("application/json");
  expect(apiResult.headers().location).toBeUndefined();
  await page.context().addCookies([
    {
      name: "bk-auth",
      value: "not-a-session",
      url: "http://127.0.0.1:3091",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/");
  await expect(page).toHaveURL("http://127.0.0.1:3091/sign-in");
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "bk-auth",
    ),
  ).toBe(false);
  expect(calls.some((call) => call.includes("/overview"))).toBe(false);
  const before = calls.length;
  const unverified = {
    access_token: "invalid-access",
    refresh_token: "invalid-refresh",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user: { ...user, id: otherWorkspaceId },
  };
  await page.context().addCookies([
    {
      name: "bk-auth",
      value: `base64-${Buffer.from(JSON.stringify(unverified)).toString("base64url")}`,
      url: "http://127.0.0.1:3091",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/");
  await expect(page).toHaveURL("http://127.0.0.1:3091/sign-in");
  expect(
    calls.slice(before).some((call) => call.includes("/api/v1/auth/session")),
  ).toBe(false);
});

test("page proxy refreshes cookies before passing a verified session to the page", async ({
  page,
}) => {
  shortLogin = true;
  const result = await page.request.post("/auth", {
    headers: { Origin: "http://127.0.0.1:3091" },
    data: {
      action: "login",
      email: user.email,
      password: "Fixture-password-123",
    },
  });
  expect(result.status()).toBe(200);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  expect(refreshes).toBeGreaterThan(0);
  const cookies = await page.context().cookies();
  expect(
    cookies.some(
      (cookie) =>
        cookie.name === "bk-auth" &&
        cookie.httpOnly &&
        cookie.sameSite === "Lax",
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
});

test("page proxy fails closed on verification outages without discarding a valid session", async ({
  page,
}) => {
  await login(page);
  guardLimited = true;
  const limited = await page.request.get("/", { maxRedirects: 0 });
  expect(limited.status()).toBe(429);
  expect(limited.headers()["retry-after"]).toBe("3");
  expect(limited.headers().location).toBeUndefined();
  guardLimited = false;
  guardUnavailable = true;
  const response = await page.request.get("/", { maxRedirects: 0 });
  expect(response.status()).toBe(503);
  expect(response.headers().location).toBeUndefined();
  expect(response.headers()["retry-after"]).toBe("5");
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "bk-auth",
    ),
  ).toBe(true);
  guardUnavailable = false;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
});

test("rate limits retain Retry-After and failed save state", async ({
  page,
}) => {
  await login(page);
  await openSetup(page);
  saveFailure = 429;
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".cloud-save-error [role=alert]")).toContainText(
    "Retry after 3 seconds",
  );
  expect(sessions).toHaveLength(1);
  expect(widgets).toHaveLength(0);
});

test("overview uses actual period requests, outages are explicit, analyst cannot create", async ({
  page,
}) => {
  await login(page);
  await page.goto("/");
  await expect(page.getByText("100", { exact: true }).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Reporting period" }).click();
  await page.getByRole("option", { name: "Last 7 days" }).click();
  await expect(page.getByText("12", { exact: true })).toBeVisible();
  expect(calls.some((call) => call.endsWith("overview?days=7"))).toBe(true);
  unavailable = true;
  await page.reload();
  await expect(
    page.getByText("Workspace service unavailable. Try again shortly."),
  ).toBeVisible();
  await expect(page.getByText("never display upstream internals")).toHaveCount(
    0,
  );
  unavailable = false;
  analyst = true;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create tool", exact: true }),
  ).toHaveCount(0);
  await page.goto("/create");
  await expect(
    page.getByRole("heading", { name: "Editor access required" }),
  ).toBeVisible();
});

test("server pagination, business profile and deletion use persisted revisions", async ({
  page,
}) => {
  await login(page);
  await openSetup(page);
  await review(page);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  secondPage = true;
  await page.getByRole("button", { name: "My tools", exact: true }).click();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Second page tool" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Previous page", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Database quote", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete draft", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(widgets).toHaveLength(1);
  await page.getByRole("button", { name: "Delete draft", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete draft", exact: true })
    .last()
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(widgets).toHaveLength(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Business name").fill("Updated legal name");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Business profile saved.")).toBeVisible();
  expect(legalName).toBe("Updated legal name");
  expect(profileRevision).toBe(2);
});

test("connected dashboard and setup remain accessible, responsive and RTL", async ({
  page,
}) => {
  await login(page);
  for (const path of ["/", "/create"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    if (path === "/")
      await page
        .getByRole("heading", { name: "Performance", exact: true })
        .waitFor();
    else await page.getByLabel("Business name").waitFor();
    await page.addScriptTag({ content: axe.source });
    expect(
      await page.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [
          v.id,
          v.nodes.map((n) => n.target),
        ]),
      ),
    ).toEqual([]);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const dir of ["ltr", "rtl"]) {
        await page.evaluate((value) => {
          document.documentElement.dir = value;
        }, dir);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
    }
  }
});

test("new account creates an authenticated workspace", async ({ page }) => {
  await login(page);
  emptyMemberships = true;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your first workspace" }),
  ).toBeVisible();
  await page.getByLabel("Workspace name").fill("New studio");
  await page.getByLabel("Workspace address").fill("new-studio");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Print Club", exact: true }),
  ).toBeVisible();
  expect(calls).toContain("POST /api/v1/workspaces");
});

test("connected initial JS stays within the retained preview baseline", async ({
  page,
  browser,
}, info) => {
  await login(page);
  const cookies = await page.context().cookies();
  const measurements: {
    path: string;
    encodedJsBytes: number;
    decodedJsBytes: number;
    scriptCount: number;
  }[] = [];
  for (const path of ["/preview", "/"]) {
    const context = await browser.newContext();
    try {
      await context.addCookies(cookies);
      const target = await context.newPage();
      await target.goto(`http://127.0.0.1:3091${path}`);
      await target
        .getByRole("heading", {
          name: path === "/" ? "Print Club" : "Welcome back, Alex!",
          exact: true,
        })
        .waitFor();
      if (path === "/")
        await target
          .getByRole("heading", { name: "Performance", exact: true })
          .waitFor();
      const sizes = await target.evaluate(() => {
        const scripts = performance
          .getEntriesByType("resource")
          .filter(
            (entry): entry is PerformanceResourceTiming =>
              entry instanceof PerformanceResourceTiming &&
              entry.initiatorType === "script",
          );
        return {
          encodedJsBytes: scripts.reduce(
            (sum, script) => sum + script.encodedBodySize,
            0,
          ),
          decodedJsBytes: scripts.reduce(
            (sum, script) => sum + script.decodedBodySize,
            0,
          ),
          scriptCount: scripts.length,
        };
      });
      measurements.push({ path, ...sizes });
      await target.screenshot({
        path: `../../tmp/ui-review/${path === "/" ? "connected-dashboard" : "retained-preview"}.png`,
        fullPage: true,
      });
    } finally {
      await context.close();
    }
  }
  await info.attach("initial-js-baseline", {
    body: JSON.stringify(measurements, null, 2),
    contentType: "application/json",
  });
  console.log("Cold initial JS measurements", JSON.stringify(measurements));
  expect(measurements[0].encodedJsBytes).toBeGreaterThan(0);
  expect(measurements[1].encodedJsBytes).toBeLessThanOrEqual(
    measurements[0].encodedJsBytes * 1.1,
  );
});
