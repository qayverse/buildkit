import axe from "axe-core";
import { test, expect, firefox, type Page } from "@playwright/test";

async function login(page: Page, email = "owner@example.test") {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Local-only-test-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByText("Open workspaces").click();
  await page.getByLabel("New workspace name").waitFor();
}

test("Studio completes onboarding through signed auth, NestJS and real PostgreSQL", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Connected print shop");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  const workspace = new URL(page.url()).searchParams.get("workspace");
  await page.getByRole("button", { name: "Get started", exact: true }).click();
  await page.getByRole("combobox", { name: "Industry", exact: true }).click();
  await page
    .getByRole("option", { name: "Printing & packaging", exact: true })
    .click();
  const next = () =>
    page.getByRole("button", { name: "Continue", exact: true }).click();
  await next();
  await page.getByText("Give an instant quote", { exact: true }).click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await next();
  await page.locator(".ob-pick").first().click();
  await next();
  await page.getByLabel("Tool name").fill("Connected quote");
  await next();
  await page.getByLabel(/Rate per unit/).fill("2.50");
  await next();
  await expect(page.locator("output")).toHaveText("$250.00");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Workspace dashboard" }),
  ).toBeVisible();
  await expect(
    page.locator(".db-grid section").first().getByText("Connected quote"),
  ).toBeVisible();
  const id = new URL(page.url()).searchParams.get("workspace") || workspace;
  expect(id).toBeTruthy();
  const sessions = await page.request.get(
    "/api/workspaces/" + id + "/discovery-sessions",
  );
  expect(sessions.status()).toBe(200);
  expect(
    (await sessions.json()).items.some(
      (item: { status: string }) => item.status === "completed",
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "My tools", exact: true }).click();
  await page
    .getByRole("button", { name: "Test Connected quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Calculate on server", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$250.00");
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3097",
  });
  try {
    const other = await context.newPage();
    await login(other, "other@example.test");
    const denied = await other.request.get(
      "/api/workspaces/" + id + "/profile",
    );
    expect(denied.status()).toBe(404);
    await other.goto("/workspaces?workspace=" + id);
    await expect(other.locator("main [role=alert]")).toBeVisible();
    await expect(other.getByText("Connected quote")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Connected template library persists favorites and the complete tool lifecycle", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Lifecycle workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  await page.goto("/workspaces/tools?workspace=" + workspace);
  await page
    .getByRole("button", { name: "Open template library", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Favorite Printing quote", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Favorite Printing quote", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "View Printing quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test template", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$30.00");
  await page
    .getByRole("button", { name: "Use Printing quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test Printing quote", exact: true })
    .click();
  await page.getByLabel("Tool name", { exact: true }).fill("Renamed quote");
  await page
    .getByRole("button", { name: "Save tool name", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test Renamed quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Duplicate tool", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Renamed quote (Copy)", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Test Renamed quote", exact: true })
    .click();
  await page.getByRole("button", { name: "Archive tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm archive", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test Renamed quote", exact: true })
    .click();
  await page.getByRole("button", { name: "Restore tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm restore", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test Renamed quote", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete tool", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Renamed quote", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Renamed quote (Copy)", exact: true }),
  ).toBeVisible();
});

test("Canonical builder autosaves, restores checkpoints and protects stale drafts", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Builder workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  const created = await page.request.post(
    "/api/workspaces/" + workspace + "/widgets",
    {
      headers: { Origin: "http://127.0.0.1:3097" },
      data: {
        source: "template",
        templateId: "printing-quote",
        name: "Builder quote",
        slug: "builder-" + crypto.randomUUID(),
      },
    },
  );
  expect(created.status()).toBe(201);
  const tool = await created.json();
  await page.goto(
    "/workspaces/builder?workspace=" + workspace + "&tool=" + tool.id,
  );
  await page
    .getByRole("button", { name: "Quantity (copies)", exact: true })
    .click();
  await page
    .getByLabel("Question label", { exact: true })
    .fill("Print quantity");
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page
    .getByRole("button", { name: "Save checkpoint", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Checkpoint saved");
  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page.getByRole("option", { name: "Rules", exact: true }).click();
  await page
    .locator("summary")
    .filter({ hasText: /^pricing$/ })
    .click();
  await page.getByLabel("Unit Rate", { exact: true }).fill("2");
  await expect(page.getByRole("status")).toHaveText("All changes saved");

  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Customer test", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Calculate sample", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$210.00");
  const url = "/api/workspaces/" + workspace + "/widgets/" + tool.id;
  const latest = await (await page.request.get(url)).json();
  const concurrent = await page.request.patch(url + "/draft", {
    headers: {
      Origin: "http://127.0.0.1:3097",
      "If-Match": '"' + latest.revision + '"',
    },
    data: { ...latest.config, currency: "EUR" },
  });
  expect(concurrent.status()).toBe(200);
  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page.getByRole("option", { name: "Appearance", exact: true }).click();
  await page.getByLabel("Currency", { exact: true }).fill("GBP");
  await expect(
    page.getByRole("heading", { name: "A newer draft exists", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Load latest saved version", exact: true })
    .click();
  await expect(page.getByLabel("Currency", { exact: true })).toHaveValue("EUR");
  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page.getByRole("option", { name: "Versions", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Restore version 1", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Checkpoint restored");
});

test("Business resources upload actual files, review rates and preserve live tools", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Resource workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  await page.goto("/workspaces/resources?workspace=" + workspace);
  await expect(
    page.getByLabel("Choose rate card", { exact: true }),
  ).toBeEnabled();
  await page.getByLabel("Choose rate card", { exact: true }).setInputFiles({
    name: "printing-rates.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('item,unit,rate\n"Printed, sheet",copy,2.50'),
  });
  await expect(
    page.getByRole("heading", { name: "Review extracted rates", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.getByLabel("Item 1", { exact: true })).toHaveValue(
    "Printed, sheet",
  );
  await page.getByLabel("Rate 1", { exact: true }).fill("3.25");
  await page
    .getByLabel("I reviewed every item, unit and rate.", { exact: true })
    .check();
  await page
    .getByRole("button", { name: "Confirm reviewed rates", exact: true })
    .click();
  await expect(
    page.getByText("Rates confirmed. Published tools have not changed.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Rate 1", { exact: true })).toHaveValue("3.25");
  await page
    .getByLabel("Describe your tool", { exact: true })
    .fill("Create a printing quote using my confirmed rates");
  await page
    .getByRole("button", { name: "Generate proposal", exact: true })
    .click();
  await expect(page.getByText(/AI authoring is unavailable/)).toBeVisible();
  const tools = await page.request.get(
    "/api/workspaces/" + workspace + "/widgets",
  );
  expect((await tools.json()).items).toHaveLength(0);
});

test("Connected CRM manages a real customer lead, notes, reports, notifications and privacy", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Studio CRM workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  const signed = await page.request.post(
    "http://127.0.0.1:3096/auth/v1/token?grant_type=password",
    { data: { email: "owner@example.test", password: "Local-only-test-123" } },
  );
  expect(signed.status()).toBe(200);
  const token = (await signed.json()).access_token;
  const headers = { Authorization: "Bearer " + token };
  const root = "http://127.0.0.1:3095/api/v1",
    path = root + "/workspaces/" + workspace;
  const created = await page.request.post(path + "/widgets", {
    headers,
    data: {
      source: "template",
      templateId: "printing-quote",
      name: "Customer quote",
      slug: "crm-browser-" + crypto.randomUUID(),
    },
  });
  expect(created.status()).toBe(201);
  const tool = await created.json();
  const approved = await page.request.post(
    path +
      "/widgets/" +
      tool.id +
      "/versions/" +
      tool.versions[0].id +
      "/approve",
    { headers },
  );
  expect(approved.status()).toBe(200);
  const published = await page.request.post(
    path + "/widgets/" + tool.id + "/publish",
    {
      headers: { ...headers, "If-Match": '"1"' },
      data: { versionId: tool.versions[0].id },
    },
  );
  expect(published.status()).toBe(200);
  await page.goto("/workspaces/leads?workspace=" + workspace);
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  const preference = page.getByLabel(
    "Email me when a customer submits a quote",
    { exact: true },
  );
  await preference.check();
  await expect(page.getByRole("status")).toHaveText(
    "Lead email notifications enabled",
  );
  const sessionId = crypto.randomUUID();
  for (const eventType of ["view", "start"]) {
    const event = await page.request.post(
      root + "/public/widgets/" + tool.slug + "/events",
      {
        data: {
          eventId: crypto.randomUUID(),
          sessionId,
          eventType,
          versionChecksum: tool.versions[0].checksum,
          source: "link",
          device: "desktop",
          consent: true,
        },
      },
    );
    expect(event.status()).toBe(200);
  }
  const submission = await page.request.post(
    root + "/public/widgets/" + tool.slug + "/submissions",
    {
      headers: { "Idempotency-Key": "browser-" + crypto.randomUUID() },
      data: {
        name: "Studio CRM customer",
        contact: "+923001234567",
        inputs: { quantity: 100 },
        versionChecksum: tool.versions[0].checksum,
        termsAccepted: true,
        notes: "Please call tomorrow",
      },
    },
  );
  expect(submission.status()).toBe(201);
  await page.getByRole("button", { name: "Inbox", exact: true }).click();
  await page
    .getByRole("button", { name: "Studio CRM customer", exact: true })
    .click();
  await expect(
    page.getByText("Please call tomorrow", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Customer status", exact: true })
    .click();
  await page.getByRole("option", { name: "qualified", exact: true }).click();
  await page
    .getByLabel("Follow-up date", { exact: true })
    .fill("2027-01-05T10:30");
  await page
    .getByRole("button", { name: "Save lead changes", exact: true })
    .click();
  await expect(page.locator(".crm-status.qualified")).toBeVisible();
  await page
    .getByLabel("New private note", { exact: true })
    .fill("Discuss premium paper options.");
  await page
    .getByRole("button", { name: "Add private note", exact: true })
    .click();
  await expect(
    page.getByText("Discuss premium paper options.", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export filtered leads", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe("buildkit-leads.csv");
  await page.getByRole("button", { name: "Analytics", exact: true }).click();
  await expect(
    page
      .locator(".crm-metrics article")
      .filter({ hasText: "Submitted" })
      .locator("strong"),
  ).toHaveText("1");
  await page
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await preference.uncheck();
  await expect(page.getByRole("status")).toHaveText(
    "Lead email notifications disabled",
  );
  await page.getByRole("button", { name: "Inbox", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete customer information", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Permanently delete information",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Studio CRM customer", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Deleted customer", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("BE-12 Settings connects business facts, teams, preferences and data controls", async ({
  page,
  browser,
}) => {
  await login(page);
  const created = await page.request.post("/api/workspaces", {
    headers: { Origin: "http://127.0.0.1:3097" },
    data: {
      name: "Connected settings workspace",
      slug: "settings-" + crypto.randomUUID(),
    },
  });
  expect(created.status()).toBe(201);
  const workspace = (await created.json()).id;
  await page.goto("/workspaces/settings?workspace=" + workspace);
  await expect(
    page.getByRole("heading", { name: "Business & settings", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Business name", { exact: true })
    .fill("Premium connected business");
  await page
    .getByLabel("Business email", { exact: true })
    .fill("hello@example.test");
  await page
    .getByRole("button", { name: "Save business profile", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Business profile saved",
  );
  await page
    .getByRole("button", { name: "Add business fact", exact: true })
    .click();
  await page.getByLabel("Fact key 1", { exact: true }).fill("brandCurrency");
  await page.getByLabel("Fact value 1", { exact: true }).fill("USD");
  await page.getByRole("checkbox", { name: "Confirmed", exact: true }).check();
  await page.getByRole("button", { name: "Save facts", exact: true }).click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Business facts saved",
  );
  await page.reload();
  await expect(page.getByLabel("Business name", { exact: true })).toHaveValue(
    "Premium connected business",
  );
  await expect(page.getByLabel("Fact value 1", { exact: true })).toHaveValue(
    "USD",
  );
  await page
    .getByRole("button", { name: "Profile history", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Saved profile versions", exact: true }),
  ).toBeVisible();
  const tool = await page.request.post(
    "/api/workspaces/" + workspace + "/widgets",
    {
      headers: { Origin: "http://127.0.0.1:3097" },
      data: {
        source: "template",
        templateId: "printing-quote",
        name: "Connected facts tool",
        slug: "facts-" + crypto.randomUUID(),
      },
    },
  );
  expect(tool.status()).toBe(201);
  await page
    .getByRole("button", { name: "Link facts to a tool", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Connected facts tool", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Business fact", exact: true })
    .click();
  await page
    .getByRole("option", { name: "brandCurrency", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save tool bindings", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Fact bindings saved",
  );
  await page.getByLabel("Fact value 1", { exact: true }).fill("EUR");
  await page.getByRole("button", { name: "Save facts", exact: true }).click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Business facts saved",
  );
  await page
    .getByRole("button", { name: "Review draft impacts", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply to draft", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Reviewed facts applied",
  );
  await page.getByRole("button", { name: "Personal", exact: true }).click();
  await page.getByLabel("Display name", { exact: true }).fill("BuildKit Owner");
  await page
    .getByRole("button", { name: "Save personal profile", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Personal profile saved",
  );
  await page.getByRole("button", { name: "Preferences", exact: true }).click();
  await page
    .getByRole("checkbox", {
      name: "Send me a weekly activity digest",
      exact: true,
    })
    .check();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Notification preference saved",
  );
  await expect(page.getByText(/^Next digest:/)).toBeVisible();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page
    .getByLabel("Invite email", { exact: true })
    .fill("other@example.test");
  await page
    .getByRole("button", { name: "Send invitation", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Invitation created",
  );
  const link = await page
    .getByLabel("Invitation link", { exact: true })
    .inputValue();
  const token = new URL(link).searchParams.get("token");
  expect(token).toBeTruthy();
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3097",
  });
  try {
    const colleague = await context.newPage();
    await login(colleague, "other@example.test");
    await colleague.goto("/join?token=" + token);
    await expect(
      colleague.getByRole("heading", {
        name: "Join Connected settings workspace",
        exact: true,
      }),
    ).toBeVisible();
    await colleague
      .getByRole("button", { name: "Accept invitation", exact: true })
      .click();
    await expect(colleague).toHaveURL(
      new RegExp("/workspaces\\?workspace=" + workspace),
    );
    expect(
      (
        await colleague.request.get("/api/workspaces/" + workspace + "/members")
      ).status(),
    ).toBe(403);
  } finally {
    await context.close();
  }
  await page.getByRole("button", { name: "Integrations", exact: true }).click();
  await page
    .getByLabel("Endpoint URL", { exact: true })
    .fill("http://127.0.0.1:43210/events");
  await page
    .getByRole("button", { name: "Connect endpoint", exact: true })
    .click();
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Webhook connected",
  );
  await expect(
    page.getByLabel("Webhook signing key", { exact: true }),
  ).not.toHaveValue("");
  await page
    .getByRole("button", { name: "Data & security", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export workspace data", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "buildkit-workspace.ndjson",
  );
  await expect(page.locator(".settings-content > [role=status]")).toContainText(
    "Complete workspace export downloaded",
  );
  await page
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", {
      name: "Confirm permanent deletion",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Confirm permanent deletion",
      exact: true,
    }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

test("BE-13 billing upgrades through signed local settlement and preserves paid drafts on downgrade", async ({
  page,
}) => {
  await login(page);
  const origin = "http://127.0.0.1:3097";
  const created = await page.request.post("/api/workspaces", {
    headers: { Origin: origin },
    data: {
      name: "Connected billing workspace",
      slug: "billing-" + crypto.randomUUID(),
    },
  });
  expect(created.status()).toBe(201);
  const workspace = (await created.json()).id;
  await page.goto("/billing?workspace=" + workspace);
  await expect(
    page.getByRole("heading", { name: "Room to grow", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".billing-notice")).toContainText("Local sandbox");
  await page.getByRole("button", { name: "Plans", exact: true }).click();
  const business = page.locator(".billing-plan").filter({
    has: page.getByRole("heading", { name: "Business", exact: true }),
  });
  await business
    .getByRole("button", { name: "Choose plan", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Continue securely", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("I reviewed this billing change.").check();
  await page
    .getByRole("button", { name: "Continue securely", exact: true })
    .click();
  await page.getByRole("link", { name: "Open local billing sandbox" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Try your billing journey",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Confirm sandbox change", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("signed event");
  await page
    .getByRole("link", { name: "Return to workspace billing", exact: true })
    .click();
  await expect(
    page
      .locator(".billing-grid")
      .getByRole("heading", { name: "Business", exact: true }),
  ).toBeVisible();
  const tool = await page.request.post(
    "/api/workspaces/" + workspace + "/widgets",
    {
      headers: { Origin: origin },
      data: {
        source: "template",
        templateId: "printing-quote",
        name: "Preserved paid draft",
        slug: "paid-draft-" + crypto.randomUUID(),
      },
    },
  );
  expect(tool.status()).toBe(201);
  const toolId = (await tool.json()).id;
  await page
    .getByRole("button", { name: "Payment & invoices", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("link", { name: "Download local invoice", exact: true })
    .first()
    .click();
  expect((await download).suggestedFilename()).toBe(
    "buildkit-local-invoice.txt",
  );
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page
    .getByRole("button", { name: "Cancel subscription", exact: true })
    .click();
  await page.getByLabel("I reviewed this billing change.").check();
  await page
    .getByRole("button", { name: "Continue securely", exact: true })
    .click();
  await page.getByRole("link", { name: "Open local billing sandbox" }).click();
  await page
    .getByRole("button", { name: "Confirm sandbox change", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("signed event");
  await page
    .getByRole("link", { name: "Return to workspace billing", exact: true })
    .click();
  await expect(page.getByText(/Cancellation is scheduled/)).toBeVisible();
  await page
    .getByRole("button", { name: "Keep subscription", exact: true })
    .click();
  await page.getByLabel("I reviewed this billing change.").check();
  await page
    .getByRole("button", { name: "Continue securely", exact: true })
    .click();
  await page.getByRole("link", { name: "Open local billing sandbox" }).click();
  await page
    .getByRole("button", { name: "Confirm sandbox change", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Return to workspace billing", exact: true })
    .click();
  await expect(page.getByText(/Cancellation is scheduled/)).toHaveCount(0);
  await page.getByRole("button", { name: "Plans", exact: true }).click();
  const free = page
    .locator(".billing-plan")
    .filter({ has: page.getByRole("heading", { name: "Free", exact: true }) });
  await free
    .getByRole("button", { name: "Review downgrade", exact: true })
    .click();
  await page.getByLabel("I reviewed this billing change.").check();
  await page
    .getByRole("button", { name: "Continue securely", exact: true })
    .click();
  await page.getByRole("link", { name: "Open local billing sandbox" }).click();
  await page
    .getByRole("button", { name: "Confirm sandbox change", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Return to workspace billing", exact: true })
    .click();
  await expect(
    page.getByText(/Your switch to Free is scheduled/),
  ).toBeVisible();
  expect(
    (
      await page.request.get(
        "/api/workspaces/" + workspace + "/widgets/" + toolId,
      )
    ).status(),
  ).toBe(200);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

test("BE-14 signed admin completes scoped controls and audit", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("BE14 Scoped business");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Administrator verification required" }),
  ).toBeVisible();
  expect((await page.request.get("/api/admin")).status()).toBe(403);
  await page.request.post("/auth", {
    headers: { Origin: "http://127.0.0.1:3097" },
    data: { action: "logout" },
  });
  await login(page, "admin@example.test");
  await page.goto("/admin");
  await expect(page.getByText(/Verified support scope/)).toBeVisible();
  await page.getByRole("button", { name: "Workspaces", exact: true }).click();
  await page
    .getByRole("button", { name: "Inspect BE14 Scoped business" })
    .click();
  const id = await page.locator("dialog[open] dd").first().innerText();
  async function confirm(kind: string, recordId: string) {
    await page.getByRole("button", { name: kind, exact: true }).click();
    await page
      .getByLabel("Support reason")
      .fill("Confirmed local administration verification");
    await page.getByLabel("Type record ID to confirm").fill(recordId);
    await page
      .getByRole("button", { name: "Confirm action", exact: true })
      .click();
    await expect(
      page.getByText("Administration service confirmed the change."),
    ).toBeVisible();
  }
  await confirm("Suspend access", id);
  await expect(page.locator("td .admin-state")).toHaveText("suspended");
  await page
    .getByRole("button", { name: "Inspect BE14 Scoped business" })
    .click();
  await confirm("Restore access", id);
  await expect(page.locator("td .admin-state")).toHaveText("active");
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page.getByRole("button", { name: "Inspect Printing quote" }).click();
  await confirm("Retire template", "printing-quote");
  await page.getByRole("button", { name: "Inspect Printing quote" }).click();
  await confirm("Activate template", "printing-quote");
  await page.getByRole("button", { name: "Audit logs", exact: true }).click();
  await expect(
    page.locator(".admin-audit").filter({ hasText: "retire-template" }).first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "System health", exact: true })
    .click();
  await expect(
    page.getByRole("cell", { name: "PostgreSQL", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(
    (
      await page.request.post("/api/admin", {
        headers: { Origin: "https://foreign.invalid" },
        data: {},
      })
    ).status(),
  ).toBe(403);
});

test("BE-15 owner publishes to an anonymous customer and receives the real inquiry", async ({
  page,
  browser,
}) => {
  await login(page);
  await page
    .getByLabel("New workspace name")
    .fill("Release acceptance business");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await page.waitForURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  expect(workspace).toBeTruthy();
  const root = "/api/workspaces/" + workspace;
  const made = await page.request.post(root + "/widgets", {
    headers: { Origin: "http://127.0.0.1:3097" },
    data: {
      source: "template",
      templateId: "printing-quote",
      name: "Signature printing estimate",
      slug: "release-" + crypto.randomUUID(),
    },
  });
  expect(made.status()).toBe(201);
  const tool = await made.json();
  await page.goto("/publishing?workspace=" + workspace + "&tool=" + tool.id);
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
    .getByRole("button", { name: "Create private review link", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Open private review", exact: true }),
  ).toBeVisible();
  const preview = await page
    .getByRole("link", { name: "Open private review", exact: true })
    .getAttribute("href");
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3097",
  });
  const customer = await context.newPage();
  try {
    await customer.goto(preview!);
    await expect(
      customer.getByText("Private review - no submissions or analytics"),
    ).toBeVisible();
    await customer.getByRole("button", { name: /Calculate estimate/ }).click();
    await expect(customer.locator("#total")).toHaveText("$30.00");
    await expect(customer.locator("#contact")).toBeHidden();
    const before = await page.request.get(root + "/leads");
    expect((await before.json()).items).toHaveLength(0);
    await page
      .getByLabel("Allowed embed origins")
      .fill("http://127.0.0.1:3097");
    await page
      .getByRole("button", { name: "Publish approved version", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText(
      "Your approved version is live.",
    );
    const link = await page
      .getByRole("link", { name: "Open published estimate", exact: true })
      .getAttribute("href");
    const response = await customer.goto(link!);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["content-security-policy"]).toContain(
      "frame-ancestors 'self' http://127.0.0.1:3097",
    );
    await customer.getByLabel("Quantity (copies)", { exact: true }).fill("200");
    await customer.getByRole("button", { name: /Calculate estimate/ }).click();
    await expect(customer.locator("#total")).toHaveText("$50.00");
    await customer
      .getByLabel("Your name", { exact: true })
      .fill("Release customer");
    await customer
      .getByLabel("Email or phone", { exact: true })
      .fill("release-customer@example.test");
    await customer.locator("#consent").check();
    let interrupted = false;
    await customer.route(
      "**/api/v1/public/widgets/*/submissions",
      async (route) => {
        if (!interrupted) {
          interrupted = true;
          const result = await route.fetch();
          expect(result.status()).toBe(201);
          await route.abort("failed");
        } else await route.continue();
      },
    );
    await customer
      .getByRole("button", { name: "Send my request", exact: true })
      .click();
    await expect(customer.locator("#failure")).not.toBeEmpty();
    await customer
      .getByRole("button", { name: "Send my request", exact: true })
      .click();
    await expect(customer.locator("#receipt-code")).toContainText("Reference:");
    expect(await customer.evaluate(() => localStorage.length)).toBe(0);
    await customer.evaluate((source) => {
      const config = document.querySelector("#widget-config");
      if (!(config instanceof HTMLScriptElement)) throw Error();
      const script = document.createElement("script");
      script.nonce = config.nonce;
      script.textContent = source;
      document.head.append(script);
    }, axe.source);
    expect(
      await customer.evaluate(async () =>
        (await window.axe.run()).violations.map((item) => item.id),
      ),
    ).toEqual([]);
    const initialScripts = await customer.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(
          (entry) =>
            entry instanceof PerformanceResourceTiming &&
            entry.initiatorType === "script",
        )
        .map((entry) => ({
          name: entry.name,
          bytes:
            entry instanceof PerformanceResourceTiming
              ? entry.encodedBodySize
              : 0,
        })),
    );
    expect(
      initialScripts.every(
        (item) => new URL(item.name).pathname === "/widget-runtime.js",
      ),
    ).toBe(true);
    expect(
      initialScripts.reduce((sum, item) => sum + item.bytes, 0),
    ).toBeLessThanOrEqual(150000);

    await page.goto("/workspaces/leads?workspace=" + workspace);
    await expect(
      page.getByText("Release customer", { exact: true }),
    ).toBeVisible();
    await customer.setViewportSize({ width: 390, height: 844 });
    expect(
      await customer.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await customer.goto("/w/not-a-published-release");
    await expect(
      customer.getByRole("heading", {
        name: "This estimate is no longer available",
      }),
    ).toBeVisible();
    await page.goto("/publishing?workspace=" + workspace + "&tool=" + tool.id);
    await page
      .getByRole("button", { name: "Unpublish tool", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm unpublish", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "Public access stopped",
    );
    const gone = await customer.goto(link!);
    expect(gone?.status()).toBe(404);
  } finally {
    await context.close();
  }
});

test("Saved workspace and edits survive reload, sign out and independent Firefox login without browser storage", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page
    .getByLabel("New workspace name")
    .fill("Server persistence acceptance");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page).toHaveURL(/onboarding\?workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  expect(workspace).toBeTruthy();
  const tools = "/workspaces/tools?workspace=" + workspace;
  await page.goto(tools);
  await page
    .getByRole("button", { name: "Open template library", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Use Printing quote", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Test Printing quote", exact: true })
    .click();
  await page
    .getByLabel("Tool name", { exact: true })
    .fill("Persisted workspace quote");
  await page
    .getByRole("button", { name: "Save tool name", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Persisted workspace quote",
      exact: true,
    }),
  ).toBeVisible();
  const response = await page.request.get(
    "/api/workspaces/" + workspace + "/widgets",
  );
  expect(response.status()).toBe(200);
  const tool = (await response.json()).items.find(
    (item: { name: string }) => item.name === "Persisted workspace quote",
  );
  expect(tool).toBeTruthy();
  const editor =
    "/workspaces/builder?workspace=" + workspace + "&tool=" + tool.id;
  await page.goto(editor);
  await page
    .getByRole("button", { name: "Quantity (copies)", exact: true })
    .click();
  await page
    .getByLabel("Question label", { exact: true })
    .fill("Persisted quantity");
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Persisted quantity", exact: true }),
  ).toBeVisible();
  await page.goto("/sign-in?step=account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/step=out/);
  await page.goto(tools);
  await expect(page.locator("main [role=alert]")).toContainText(
    "session expired",
  );
  await expect(
    page.getByRole("heading", {
      name: "Persisted workspace quote",
      exact: true,
    }),
  ).toHaveCount(0);
  await login(page);
  await page.goto(editor);
  await expect(
    page.getByRole("button", { name: "Persisted quantity", exact: true }),
  ).toBeVisible();
  const secondBrowser = await firefox.launch({ channel: undefined });
  const context = await secondBrowser.newContext({
    baseURL: "http://127.0.0.1:3097",
  });
  try {
    const second = await context.newPage();
    await login(second);
    await second.goto(editor);
    await expect(
      second.getByRole("heading", {
        name: "Persisted workspace quote",
        exact: true,
      }),
    ).toBeVisible();
    await second
      .getByRole("button", { name: "Persisted quantity", exact: true })
      .click();
    await second
      .getByLabel("Question label", { exact: true })
      .fill("Cross-browser quantity");
    await expect(second.getByRole("status")).toHaveText("All changes saved");
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Cross-browser quantity", exact: true }),
    ).toBeVisible();
    for (const current of [page, second])
      expect(
        await current.evaluate(() => ({
          local: localStorage.length,
          session: sessionStorage.length,
        })),
      ).toEqual({ local: 0, session: 0 });
    await page.goto("/workspaces?workspace=" + workspace);
    await expect(
      page
        .locator(".db-live-tools")
        .getByText("Persisted workspace quote", { exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
    await secondBrowser.close();
  }
});
