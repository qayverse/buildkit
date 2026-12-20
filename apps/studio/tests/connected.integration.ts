import axe from "axe-core";
import { test, expect, firefox, type Page } from "@playwright/test";

async function login(page: Page, email = "owner@example.test") {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Local-only-test-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:3097/workspaces");
  await page.getByLabel("New workspace name").waitFor();
}

test("Reviewed rate binding persists a draft and changes customer pricing only after publication", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Reviewed pricing business");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await page.waitForURL(/workspace=/);
  const workspace = new URL(page.url()).searchParams.get("workspace");
  const root = `/api/workspaces/${workspace}`;
  const headers = { Origin: "http://127.0.0.1:3097" };
  const made = await page.request.post(root + "/widgets", {
    headers,
    data: {
      source: "blank",
      name: "Reviewed quantity estimate",
      slug: "reviewed-" + crypto.randomUUID(),
      config: {
        fields: [
          {
            id: "quantity",
            label: "Quantity",
            type: "number",
            defaultValue: 2,
          },
        ],
        pricing: { mode: "per_unit", unitFieldId: "quantity", unitRate: 20 },
      },
    },
  });
  expect(made.status()).toBe(201);
  const original = await made.json();
  const approve = async (id: string) => {
    const current = await (
      await page.request.get(`${root}/widgets/${original.id}`)
    ).json();
    expect(
      (
        await page.request.post(
          `${root}/widgets/${original.id}/versions/${id}/approve`,
          {
            headers: { ...headers, "If-Match": `"${current.revision}"` },
            data: {},
          },
        )
      ).status(),
    ).toBe(200);
  };
  const publish = async (id: string) => {
    const current = await (
      await page.request.get(`${root}/widgets/${original.id}`)
    ).json();
    expect(
      (
        await page.request.post(`${root}/widgets/${original.id}/publish`, {
          headers: { ...headers, "If-Match": `"${current.revision}"` },
          data: { versionId: id },
        })
      ).status(),
    ).toBe(200);
  };
  await approve(original.versions[0].id);
  await publish(original.versions[0].id);
  const publicContext = await browser.newContext();
  try {
    const publicPage = await publicContext.newPage();
    const expectPrice = async (amount: string) => {
      await publicPage.goto(`http://127.0.0.1:3097/w/${original.slug}`);
      await publicPage
        .getByRole("button", { name: /Calculate estimate/ })
        .click();
      await expect(publicPage.locator("#total")).toHaveText(amount);
    };
    await expectPrice("$40.00");
    await page.goto(`/workspaces/resources?workspace=${workspace}`);
    await expect(
      page.getByLabel("Choose rate card", { exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Choose rate card", { exact: true }).setInputFiles({
      name: "reviewed-prices.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("item,unit,rate\nPrinted sheet,copy,30"),
    });
    await expect(
      page.getByRole("heading", {
        name: "Review extracted rates",
        exact: true,
      }),
    ).toBeVisible({ timeout: 25000 });
    const jobId = new URL(page.url()).searchParams.get("job");
    const job = await (
      await page.request.get(`${root}/rate-cards/jobs/${jobId}`)
    ).json();
    const bindingBody = {
      rates: job.extractedVersion.extractedRates,
      widgetId: original.id,
      widgetRevision: original.revision,
    };
    expect(
      (
        await page.request.post(`${root}/rate-cards/jobs/${jobId}/confirm`, {
          headers,
          data: bindingBody,
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await (
          await page.request.get(`${root}/rate-cards/jobs/${jobId}`)
        ).json()
      ).status,
    ).toBe("extracted");
    expect(
      (await (await page.request.get(`${root}/widgets/${original.id}`)).json())
        .config.pricing.unitRate,
    ).toBe(20);
    const outside = await page.request.post(
      "http://127.0.0.1:3096/auth/v1/token?grant_type=password",
      {
        data: { email: "other@example.test", password: "Local-only-test-123" },
      },
    );
    expect(outside.status()).toBe(200);
    const outsideToken = (await outside.json()).access_token;
    expect(
      (
        await page.request.post(
          `http://127.0.0.1:3095/api/v1/workspaces/${workspace}/rate-cards/jobs/${jobId}/confirm`,
          {
            headers: { Authorization: "Bearer " + outsideToken },
            data: bindingBody,
          },
        )
      ).status(),
    ).toBe(404);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.addScriptTag({ content: axe.source });
    expect(
      await page.evaluate(async () => {
        const shell = document.querySelector(".workspace-shell");
        if (!shell) throw new Error("Workspace navigation missing");
        return (
          await window.axe.run(shell, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations;
      }),
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath("reviewed-rates-mobile.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    const toolsLoaded = page.waitForResponse(
      (response) =>
        response.request().method() === "GET" &&
        response.url().includes("/widgets?limit=50"),
    );
    await page
      .getByRole("button", { name: "Load available tools", exact: true })
      .click();
    expect((await toolsLoaded).ok()).toBe(true);
    await expect(
      page
        .getByRole("combobox", { name: "Tool to update", exact: true })
        .locator("option", { hasText: "Reviewed quantity estimate" }),
    ).toHaveCount(1, { timeout: 15000 });
    await page
      .getByRole("combobox", { name: "Tool to update", exact: true })
      .selectOption(original.id);
    await page
      .getByLabel("I reviewed every item, unit and rate.", { exact: true })
      .check();
    await page
      .getByRole("button", { name: "Confirm reviewed rates", exact: true })
      .click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Rates applied to a new saved draft version" }),
    ).toContainText("Rates applied to a new saved draft version");
    await page.reload();
    const draft = await (
      await page.request.get(`${root}/widgets/${original.id}`)
    ).json();
    expect(draft.config.pricing.unitRate).toBe(30);
    const saved = draft.versions.find(
      (version: { versionNumber: number }) =>
        version.versionNumber > original.versions[0].versionNumber,
    );
    expect(saved.status).toBe("draft");
    const duplicate = await page.request.post(
      `${root}/rate-cards/jobs/${jobId}/confirm`,
      { headers, data: { ...bindingBody, widgetRevision: draft.revision } },
    );
    expect(duplicate.status()).toBe(409);
    expect(
      (await (await page.request.get(`${root}/widgets/${original.id}`)).json())
        .versions,
    ).toHaveLength(draft.versions.length);
    await expectPrice("$40.00");
    // Approval is mandatory; a newly created draft version cannot be published.
    expect(
      (
        await page.request.post(`${root}/widgets/${original.id}/publish`, {
          headers: { ...headers, "If-Match": `"${draft.revision}"` },
          data: { versionId: saved.id },
        })
      ).status(),
    ).toBe(409);
    await approve(saved.id);
    await publish(saved.id);
    await expectPrice("$60.00");
  } finally {
    await publicContext.close();
  }
});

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
  const profileBefore = await (
    await page.request.get(`/api/workspaces/${id}/profile`)
  ).json();
  await page.getByRole("link", { name: "Create tool", exact: true }).click();
  await expect(page).toHaveURL(/workspaces\/tools.*library=1/);
  await page
    .getByRole("button", { name: "Start from scratch", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Untitled tool", exact: true }),
  ).toBeVisible();
  const profileAfter = await (
    await page.request.get(`/api/workspaces/${id}/profile`)
  ).json();
  expect(profileAfter.revision).toBe(profileBefore.revision);
  await page.goto(`/onboarding?workspace=${id}`);
  await expect(page).toHaveURL(/workspaces\/tools.*library=1/);
  await page
    .getByRole("link", { name: "Workspace dashboard", exact: true })
    .click();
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

test("Canonical builder saves manually, restores checkpoints and protects stale drafts", async ({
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
    .fill("Temporary label");
  await expect(
    page.getByText("Unsaved changes", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(page.getByLabel("Question label", { exact: true })).toHaveValue(
    "Quantity (copies)",
  );
  await page
    .getByLabel("Question label", { exact: true })
    .fill("Print quantity");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page.getByRole("button", { name: "Save version", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Version saved");
  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page.getByRole("option", { name: "Rules", exact: true }).click();
  await page
    .locator("summary")
    .filter({ hasText: /^pricing$/ })
    .click();
  await page.getByLabel("Unit Rate", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");

  await page
    .getByRole("combobox", { name: "Editor section", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Customer test", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Run customer test", exact: true })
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
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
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
  await page
    .getByRole("button", { name: "Restore version 1", exact: true })
    .click();
  const restoreDialog = page.getByRole("dialog", {
    name: "Restore saved version?",
  });
  await expect(
    restoreDialog.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(restoreDialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Restore version 1", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Restore version 1", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Restore saved version?" })
    .getByRole("button", { name: "Restore version", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Saved version restored");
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
    page.getByRole("status").filter({
      hasText: "Rates confirmed. Published tools have not changed.",
    }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Rate 1", { exact: true })).toHaveValue("3.25");
  await page
    .getByLabel("Describe your tool", { exact: true })
    .fill("Create a printing quote using my confirmed rates");
  await page.getByLabel("What prices or rules should we use?").fill("3.25 per item");
  await page.getByLabel(/Use one AI credit/).check();
  await page
    .getByRole("button", { name: "Generate proposal", exact: true })
    .click();
  await expect(page.getByText(/The assistant is unavailable/)).toBeVisible();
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
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Lead email notifications enabled" }),
  ).toHaveText("Lead email notifications enabled");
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
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Lead email notifications disabled" }),
  ).toHaveText("Lead email notifications disabled");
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
    .locator("summary")
    .filter({ hasText: "Reusable business details" })
    .click();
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
  await page
    .locator("summary")
    .filter({ hasText: "Reusable business details" })
    .click();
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
  await expect(
    page.getByRole("button", { name: "Export workspace data", exact: true }),
  ).toBeDisabled();
  await expect(page.locator("#export-note")).toHaveText("Coming soon");
  const exported = await page.request.get(
    "/api/workspaces/" + workspace + "/data/export",
  );
  expect(exported.ok()).toBe(true);
  expect(exported.headers()["content-disposition"]).toContain(
    "buildkit-workspace.ndjson",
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
  await expect(page.locator("main")).not.toContainText("\uFFFD");
  await page.screenshot({
    path: "../../tmp/product-review/admin-desktop.png",
    fullPage: true,
  });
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
  await expect(page.locator("main")).not.toContainText("\uFFFD");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "../../tmp/product-review/admin-mobile.png",
    fullPage: true,
  });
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
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Persisted quantity", exact: true }),
  ).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/step=out/);
  await page.goto(tools);
  await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true }),
  ).toBeVisible();
  expect((await page.request.get("/api/workspaces")).status()).toBe(401);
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
    await second
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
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

test("Onboarding resumes saved steps, supports browser history and explicitly cancels or starts fresh", async ({
  page,
}) => {
  await login(page);
  await page.getByLabel("New workspace name").fill("Resumable setup workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Get started", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 760 });
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(
      async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations,
    ),
  ).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath("onboarding-320-rtl.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => {
    document.documentElement.dir = "ltr";
  });
  await page.getByRole("button", { name: "Get started", exact: true }).click();
  await page.getByRole("combobox", { name: "Industry", exact: true }).click();
  await page
    .getByRole("option", { name: "Printing & packaging", exact: true })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const workspace = new URL(page.url()).searchParams.get("workspace");
  const first = new URL(page.url()).searchParams.get("session");
  expect(first).toBeTruthy();
  await expect(page).toHaveURL(/step=2/);
  await page.goBack();
  await expect(
    page.getByRole("heading", {
      name: "Tell us about your business",
      exact: true,
    }),
  ).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole("heading", {
      name: "What do your customers need?",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save & exit", exact: true }).click();
  await page.getByRole("link", { name: "Resume setup", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "What do your customers need?",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "What do your customers need?",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start fresh", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Start fresh", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Get started", exact: true }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(
          `/api/workspaces/${workspace}/discovery-sessions/${first}`,
        )
      ).json()
    ).status,
  ).toBe("abandoned");
  await page.getByRole("button", { name: "Get started", exact: true }).click();
  await expect(page).toHaveURL(/session=/);
  const second = new URL(page.url()).searchParams.get("session");
  expect(second).toBeTruthy();
  expect(second).not.toBe(first);
  // A CAS failure must keep the session visible and never silently discard it.
  await page.route(`**/discovery-sessions/${second}`, async (route) => {
    if (
      route.request().method() === "PATCH" &&
      route.request().postDataJSON().status === "abandoned"
    ) {
      await route.fulfill({ status: 409, json: {} });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Cancel setup", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel setup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Setup paused", exact: true }),
  ).toBeVisible();
  expect(
    (
      await (
        await page.request.get(
          `/api/workspaces/${workspace}/discovery-sessions/${second}`,
        )
      ).json()
    ).status,
  ).toBe("in_progress");
  await page.unroute(`**/discovery-sessions/${second}`);
  await page
    .getByRole("button", { name: "Reload saved version", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Cancel setup", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel setup", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel setup", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Workspace dashboard", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Resume setup", exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await (
        await page.request.get(
          `/api/workspaces/${workspace}/discovery-sessions/${second}`,
        )
      ).json()
    ).status,
  ).toBe("abandoned");
});

for (const role of ["analyst", "editor", "admin"] as const) {
  test(`Invited ${role} receives appropriate dashboard, builder and publication controls`, async ({
    page,
    browser,
  }) => {
    await login(page);
    const headers = { Origin: "http://127.0.0.1:3097" };
    const created = await page.request.post("/api/workspaces", {
      headers,
      data: {
        name: `${role} permission workspace`,
        slug: `roles-${crypto.randomUUID()}`,
      },
    });
    expect(created.status()).toBe(201);
    const workspace = (await created.json()).id;
    const toolResponse = await page.request.post(
      `/api/workspaces/${workspace}/widgets`,
      {
        headers,
        data: {
          source: "template",
          templateId: "printing-quote",
          name: "Permission check",
          slug: `roles-${crypto.randomUUID()}`,
        },
      },
    );
    expect(toolResponse.status()).toBe(201);
    const tool = await toolResponse.json();
    const invitation = await page.request.post(
      `/api/workspaces/${workspace}/invitations`,
      { headers, data: { email: "other@example.test", role } },
    );
    expect(invitation.ok()).toBe(true);
    const token = new URL((await invitation.json()).inviteUrl).searchParams.get(
      "token",
    );
    const context = await browser.newContext({
      baseURL: "http://127.0.0.1:3097",
    });
    try {
      const member = await context.newPage();
      await login(member, "other@example.test");
      await member.goto(`/join?token=${token}`);
      await member
        .getByRole("button", { name: "Accept invitation", exact: true })
        .click();
      await expect(
        member.getByRole("heading", {
          name: "Workspace dashboard",
          exact: true,
        }),
      ).toBeVisible();
      if (role === "analyst")
        await expect(
          member.getByRole("link", { name: "Set up workspace", exact: true }),
        ).toHaveCount(0);
      await member.goto(
        `/workspaces/builder?workspace=${workspace}&tool=${tool.id}`,
      );
      await member
        .getByRole("button", { name: "Quantity (copies)", exact: true })
        .click();
      if (role === "analyst") {
        await expect(
          member.getByLabel("Question label", { exact: true }),
        ).toBeDisabled();
        await expect(
          member.getByRole("button", { name: "Add question", exact: true }),
        ).toBeDisabled();
        expect(
          (
            await member.request.patch(
              `/api/workspaces/${workspace}/widgets/${tool.id}/draft`,
              {
                headers: { ...headers, "If-Match": `"${tool.revision}"` },
                data: tool.config,
              },
            )
          ).status(),
        ).toBe(403);
      } else {
        await expect(
          member.getByLabel("Question label", { exact: true }),
        ).toBeEnabled();
        await member
          .getByLabel("Question label", { exact: true })
          .fill(`${role} quantity`);
        await member
          .getByRole("button", { name: "Save changes", exact: true })
          .click();
        await expect(
          member.getByRole("status").filter({ hasText: "All changes saved" }),
        ).toBeVisible();
      }
      if (role === "analyst") {
        await member
          .getByRole("combobox", { name: "Editor section", exact: true })
          .click();
        await member
          .getByRole("option", { name: "Rules", exact: true })
          .click();
        await member
          .locator("summary")
          .filter({ hasText: /^pricing$/ })
          .click();
        await expect(
          member.getByLabel("Unit Rate", { exact: true }),
        ).toBeDisabled();
        await member
          .getByRole("combobox", { name: "Editor section", exact: true })
          .click();
        await member
          .getByRole("option", { name: "Customer test", exact: true })
          .click();
        await member
          .getByRole("button", { name: "Run customer test", exact: true })
          .click();
        await expect(member.locator("output")).toContainText("$");
        await member.screenshot({
          path: test.info().outputPath("analyst-builder.png"),
          fullPage: true,
        });
      }
      await member.goto(`/publishing?workspace=${workspace}&tool=${tool.id}`);
      await expect(
        member.getByRole("button", {
          name: "Approve this version",
          exact: true,
        }),
      ).toBeDisabled();
      if (role === "admin") {
        await member.getByRole("checkbox").check();
        await expect(
          member.getByRole("button", {
            name: "Approve this version",
            exact: true,
          }),
        ).toBeEnabled();
        await member
          .getByRole("button", { name: "Approve this version", exact: true })
          .click();
        await expect(
          member.getByRole("button", {
            name: "Publish approved version",
            exact: true,
          }),
        ).toBeEnabled();
      } else {
        await expect(member.getByRole("checkbox")).toBeDisabled();
        await expect(
          member.getByRole("button", {
            name: "Publish approved version",
            exact: true,
          }),
        ).toBeDisabled();
        expect(
          (
            await member.request.post(
              `/api/workspaces/${workspace}/widgets/${tool.id}/versions/${tool.versions[0].id}/approve`,
              {
                headers: { ...headers, "If-Match": `"${tool.revision}"` },
                data: {},
              },
            )
          ).status(),
        ).toBe(403);
      }
      if (role === "analyst") {
        await expect(
          member.getByRole("button", {
            name: "Create private review link",
            exact: true,
          }),
        ).toBeDisabled();
        await member.goto(`/onboarding?workspace=${workspace}`);
        await expect(
          member.getByRole("heading", {
            name: "Access restricted",
            exact: true,
          }),
        ).toBeVisible();
        await member.goto(`/workspaces/leads?workspace=${workspace}`);
        await expect(
          member.getByRole("heading", {
            name: "Understand your customer journey.",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          member.getByRole("button", { name: "Inbox", exact: true }),
        ).toHaveCount(0);
        expect(
          (
            await member.request.get(`/api/workspaces/${workspace}/leads`)
          ).status(),
        ).toBe(403);
        await member.goto(`/workspaces/resources?workspace=${workspace}`);
        await expect(
          member.getByLabel("Choose rate card", { exact: true }),
        ).toBeDisabled();
      } else {
        await member
          .getByRole("button", {
            name: "Create private review link",
            exact: true,
          })
          .click();
        await expect(
          member.getByRole("link", {
            name: "Open private review",
            exact: true,
          }),
        ).toBeVisible();
      }
      if (role === "editor") {
        const members = await (
          await page.request.get(`/api/workspaces/${workspace}/members`)
        ).json();
        const colleague = members.members.find(
          (member: { role: string }) => member.role === "editor",
        );
        expect(colleague).toBeTruthy();
        const downgraded = await page.request.patch(
          `/api/workspaces/${workspace}/members/${colleague.id}`,
          {
            headers: { ...headers, "If-Match": `"${colleague.revision}"` },
            data: { role: "analyst" },
          },
        );
        expect(downgraded.ok()).toBe(true);
        await member.goto(
          `/workspaces/builder?workspace=${workspace}&tool=${tool.id}`,
        );
        await expect(
          member.getByRole("button", { name: "Add question", exact: true }),
        ).toBeDisabled();
      }
      await member.goto(`/billing?workspace=${workspace}`);
      await expect(
        member.getByRole("heading", { name: "Access restricted", exact: true }),
      ).toBeVisible();
      expect(
        (
          await member.request.get(`/api/workspaces/${workspace}/billing`)
        ).status(),
      ).toBe(403);
      expect(
        await member.evaluate(() => [
          localStorage.length,
          sessionStorage.length,
        ]),
      ).toEqual([0, 0]);
    } finally {
      await context.close();
    }
  });
}

test("Permission lookup failure never mounts protected builder controls", async ({
  page,
}) => {
  await login(page);
  const created = await page.request.post("/api/workspaces", {
    headers: { Origin: "http://127.0.0.1:3097" },
    data: { name: "Permission outage", slug: `access-${crypto.randomUUID()}` },
  });
  expect(created.status()).toBe(201);
  const workspace = (await created.json()).id;
  let detailRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/widgets/")) detailRequests++;
  });
  await page.route(`**/api/workspaces/${workspace}/settings`, (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto(
    `/workspaces/builder?workspace=${workspace}&tool=${crypto.randomUUID()}`,
  );
  await expect(page.locator("main [role=alert]")).toContainText(
    "temporarily unavailable",
  );
  await expect(
    page.getByRole("button", { name: "Add question", exact: true }),
  ).toHaveCount(0);
  expect(detailRequests).toBe(0);
  await page.unroute(`**/api/workspaces/${workspace}/settings`);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.locator("main [role=alert]")).toBeVisible();
  expect(detailRequests).toBe(1);
});
