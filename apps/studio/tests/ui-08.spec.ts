import axe from "axe-core";
import { test, expect } from "@playwright/test";
import { initial, defaults } from "../src/app/model";
import {
  parseRates,
  applyVersion,
  validCards,
} from "../src/app/resources/data";
import {
  createWorkspace,
  createTool,
  noBrowserStorage,
} from "./live-workspace";
test("reject hostile imports and incompatible affected tools", () => {
  expect(() => parseRates("name,rate,fee\n=IMPORTXML(x),1,0")).toThrow();
  expect(() => parseRates("name,rate,fee\nOne,1,0\none,2,0")).toThrow();
  expect(validCards([null])).toBe(false);
  const version = {
    id: "v",
    at: new Date().toISOString(),
    source: "a.csv",
    currency: "USD",
    rows: [{ name: "Standard", rate: "2", fee: "0" }],
  };
  expect(() =>
    applyVersion(
      {
        ...defaults,
        tools: [
          {
            ...initial,
            id: "x",
            name: "X",
            live: false,
            views: 0,
            leads: 0,
            archived: true,
            rateSource: { card: "c", version: "old", row: "Standard" },
          },
        ],
      },
      { id: "c", name: "Card", versions: [] },
      version,
      ["x"],
    ),
  ).toThrow();
});

test("rate import correction, reviewed versions and saved tools remain independent", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  const baseline = await (
    await page.request.get(`/api/workspaces/${workspace}/widgets/${tool.id}`)
  ).json();
  await page.goto(`/resources?workspace=${workspace}`);
  const upload = async (rate: string) => {
    await expect(
      page.getByLabel("Choose rate card", { exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Choose rate card", { exact: true }).setInputFiles({
      name: "rates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("item,unit,rate\nStandard,copy," + rate),
    });
    await expect(
      page.getByRole("heading", {
        name: "Review extracted rates",
        exact: true,
      }),
    ).toBeVisible({ timeout: 20000 });
    await page.getByLabel("Rate 1", { exact: true }).fill(rate);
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
  };
  await upload("2.25");
  const cards = await (
    await page.request.get(`/api/workspaces/${workspace}/rate-cards`)
  ).json();
  const name = cards.items[0].name;
  await page
    .getByRole("button", { name: "Add version to " + name, exact: true })
    .click();
  await upload("3.25");
  await page
    .getByRole("button", { name: "Compare latest rates", exact: true })
    .click();
  await expect(page.getByText(/1 rates changed/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Rate 1", { exact: true })).toHaveValue("3.25");
  expect(
    await (
      await page.request.get(`/api/workspaces/${workspace}/widgets/${tool.id}`)
    ).json(),
  ).toEqual(baseline);
});
test("AI unavailable and reviewed proposal contract never silently save", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  await page.goto(`/resources?workspace=${workspace}`);
  await page
    .getByLabel("Describe your tool", { exact: true })
    .fill("Create a printing quote with reviewed rates");
  await page
    .getByRole("button", { name: "Generate proposal", exact: true })
    .click();
  await expect(page.getByText(/AI authoring is unavailable/)).toBeVisible();
  // Inject only a provider response; draft validation/persistence still use real NestJS/PostgreSQL.
  await page.route("**/ai/generate-draft", (route) =>
    route.fulfill({
      json: { recommendedTitle: "Reviewed shipping", draftConfig: tool.config },
    }),
  );
  await page
    .getByRole("button", { name: "Generate proposal", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Save reviewed draft", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("I reviewed the proposed business facts and pricing.", {
      exact: true,
    })
    .check();
  await page
    .getByRole("button", { name: "Save reviewed draft", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Open your draft", exact: true }),
  ).toBeVisible();
  const tools = await (
    await page.request.get(`/api/workspaces/${workspace}/widgets`)
  ).json();
  expect(
    tools.items.some(
      (item: { name: string }) => item.name === "Reviewed shipping",
    ),
  ).toBe(true);
  await noBrowserStorage(page);
});
test("clarification, quota feedback and rejection preserve saved server drafts", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace);
  const path = `/api/workspaces/${workspace}/widgets/${tool.id}`;
  const baseline = await (await page.request.get(path)).json();
  let calls = 0;
  await page.route("**/ai/generate-draft", (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({
          json: {
            recommendedTitle: "Review",
            clarificationQuestions: [
              {
                id: "rate",
                prompt: "What is your unit rate?",
                type: "text",
                required: true,
              },
            ],
          },
        })
      : calls === 2
        ? route.fulfill({ status: 429, json: {} })
        : route.fulfill({ json: { draftConfig: tool.config } });
  });
  await page.goto(`/resources?workspace=${workspace}`);
  await page
    .getByLabel("Describe your tool", { exact: true })
    .fill("Create a printing quote");
  await page
    .getByRole("button", { name: "Generate proposal", exact: true })
    .click();
  await page.getByLabel("What is your unit rate?", { exact: true }).fill("5");
  await page
    .getByRole("button", { name: "Refine proposal", exact: true })
    .click();
  await expect(page.locator("main [role=alert]")).toContainText("Too many");
  await page
    .getByRole("button", { name: "Refine proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Discard proposal", exact: true })
    .click();
  expect(await (await page.request.get(path)).json()).toEqual(baseline);
});
test("resource layout supports narrow RTL and accessible controls", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto(`/resources?workspace=${workspace}`);
  await page
    .getByRole("heading", {
      name: "Knowledge that powers your tools",
      exact: true,
    })
    .waitFor();
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
  ).toEqual([]);
});
