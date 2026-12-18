import axe from "axe-core";
import { test, expect } from "@playwright/test";
import { defaults, initial, storageKey } from "../src/app/model";
import {
  parseRates,
  applyVersion,
  validCards,
} from "../src/app/resources/data";
test("rate import corrections, linking, change approval and versions", async ({
  page,
}) => {
  await page.goto("/tools");
  await page.evaluate(
    ({ key, data }) => localStorage.setItem(key, JSON.stringify(data)),
    {
      key: storageKey,
      data: {
        ...defaults,
        tools: [
          {
            ...initial,
            id: "draft",
            name: "Quote",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/resources");
  const upload = async (text: string) =>
    page.getByLabel("Choose document").setInputFiles({
      name: "rates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await upload("name,rate,fee\nStandard,-1,0");
  await expect(page.locator("main [role=alert]")).toContainText("Check row");
  await upload("name,rate,fee\nStandard,2,0");
  await page.getByLabel("rate row 1", { exact: true }).fill("3");
  await page.getByText("Review changes", { exact: true }).click();
  await page
    .getByLabel("I reviewed the rates, currency and selected tools.")
    .check();
  await page.getByText("Approve and save").click();
  await page.goto("/tools/detail?id=draft");
  await page
    .getByLabel("Approved rate")
    .selectOption({ label: "rates · Standard" });
  await page.getByLabel("Apply these reviewed rates to this draft.").check();
  await page.getByText("Link and apply rates").click();
  await page.goto("/resources");
  await page.getByText("Open rate card").click();
  await upload("name,rate,fee\nStandard,5,0");
  await page.getByText("Review changes", { exact: true }).click();
  await expect(page.getByText(/Standard · Changed/)).toBeVisible();
  await page.getByRole("checkbox", { name: "Quote", exact: true }).check();
  await page
    .getByLabel("I reviewed the rates, currency and selected tools.")
    .check();
  await page.getByText("Approve and save").click();
  await page.goto("/tools/detail?id=draft");
  await expect(page.getByLabel("Rate per unit")).toHaveValue("5");
  await page.goto("/resources");
  await expect(page.getByText(/Version 2/)).toBeVisible();
});
test("AI unavailable response and reviewed provider contract", async ({
  page,
}) => {
  await page.goto("/resources");
  await page.getByRole("button", { name: "AI assistant", exact: true }).click();
  await page.getByLabel("Your request").fill("Create a shipping quote");
  await page.getByText("Generate proposal", { exact: true }).click();
  await expect(page.locator("main [role=alert]")).toContainText(
    "awaiting connection",
  );
  await page.route("**/api/assistant", (r) =>
    r.fulfill({
      json: {
        name: "Shipping",
        rate: "4",
        fee: "1",
        template: 2,
        explanation: "Reviewed example response",
      },
    }),
  );
  await page.getByText("Retry generation").click();
  await expect(page.getByText("Accept proposal")).toBeDisabled();
  await page.getByLabel("I reviewed the proposed values.").check();
  await page.getByText("Accept proposal").click();
  await expect(page.getByRole("status")).toHaveText(
    "Proposal saved as a draft.",
  );
  await page.goto("/tools");
  await expect(
    page.getByRole("link", { name: "Shipping", exact: true }),
  ).toBeVisible();
});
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

test("clarification, quota feedback and rejection preserve local drafts", async ({
  page,
}) => {
  await page.goto("/resources");
  await page.getByRole("button", { name: "AI assistant", exact: true }).click();
  let calls = 0;
  await page.route("**/api/assistant", (r) => {
    calls++;
    if (calls === 1)
      return r.fulfill({ json: { question: "What is your unit rate?" } });
    if (calls === 2) return r.fulfill({ status: 429, json: {} });
    return r.fulfill({
      json: {
        name: "Draft",
        rate: "5",
        fee: "0",
        template: 0,
        explanation: "Unit rate supplied by the owner.",
      },
    });
  });
  await page.getByLabel("Your request").fill("Create a quote");
  await page.getByText("Generate proposal", { exact: true }).click();
  await page.getByLabel("What is your unit rate?").fill("5");
  await page.getByText("Generate proposal", { exact: true }).click();
  await expect(page.locator("main [role=alert]")).toContainText("limit");
  const before = await page.evaluate(
    (k) => localStorage.getItem(k),
    storageKey,
  );
  await page.getByText("Retry generation").click();
  await page.getByText("Reject", { exact: true }).click();
  expect(await page.evaluate((k) => localStorage.getItem(k), storageKey)).toBe(
    before,
  );
});

test("resource layout supports narrow RTL and accessible controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/resources");
  await page
    .getByRole("heading", { name: "Build with your knowledge" })
    .waitFor();
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.addScriptTag({ content: axe.source });
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "AI assistant", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect(
    await page.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
    ),
  ).toEqual([]);
});
