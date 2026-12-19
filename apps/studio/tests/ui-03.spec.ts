import { test, expect, type Page } from "@playwright/test";
import axe from "axe-core";
import { createWorkspace, noBrowserStorage } from "./live-workspace";
import {
  rates,
  rank,
  empty,
  industries,
  objectives,
  question,
  issue,
  readSetup,
} from "../src/app/onboarding/discovery";

const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const next = (p: Page) => click(p, "Continue");
async function pick(p: Page, label: string, name: string) {
  await p.getByRole("combobox", { name: label, exact: true }).click();
  await p.getByRole("option", { name, exact: true }).click();
}
async function business(p: Page, name: string) {
  const workspace = await createWorkspace(p);
  await p.goto("/onboarding?workspace=" + workspace);
  await click(p, "Get started");
  await p.getByLabel("Business name").fill("Indigo Works");
  await pick(p, "Industry", name);
}
test("all industry questions, deterministic choices and strict file boundaries", () => {
  const prompts = new Set();
  for (const [industry] of industries)
    for (const [goal] of objectives) {
      const s = { ...empty, industry, goal, business: "Example", answer: "No" };
      prompts.add(question(s)?.[2]);
      expect(issue(s, 2)).toBe("");
      expect(rank(s)).toEqual(rank(s));
    }
  expect(prompts.size).toBe(industries.length);
  expect(() => readSetup({ ...empty, version: 3 })).toThrow();
  expect(rates("name,rate,fee\r\nBasic,3.14,0")).toHaveLength(1);
  for (const v of [
    "bad",
    "=123,3,1",
    "A,-2,0",
    "A,1,1\na,2,0",
    "A,0.001,0",
    Array.from({ length: 101 }, (_, i) => i + ",1,0").join("\n"),
  ])
    expect(() => rates("name,rate,fee\n" + v)).toThrow();
});
test("printing, autosave, CSV review and dashboard handoff", async ({
  page,
}) => {
  await business(page, "Printing & packaging");
  await pick(page, "Country", "Pakistan");
  await pick(page, "Currency", "PKR");
  await pick(page, "Time zone", "Asia/Karachi");
  await next(page);
  await page.getByText("Give an instant quote", { exact: true }).click();
  await click(page, "Yes");
  await pick(page, "Preferred inquiry channel", "WhatsApp");
  await next(page);
  await expect(page.getByText(/Enter the WhatsApp/)).toBeVisible();
  await page.getByLabel("WhatsApp number").fill("+923001234567");
  await next(page);
  await page.locator(".ob-pick").first().click();
  await next(page);
  await page.getByLabel("Tool name").fill("Booklet pricing");
  await expect(page.getByLabel("Tool name")).toHaveValue("Booklet pricing");
  await click(page, "Teal");
  await expect(page.getByText("Workspace sync")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Tool name")).toHaveValue("Booklet pricing");
  await next(page);
  await page.getByText("Import a CSV rate card").click();
  const upload = (data: string) =>
    page.getByLabel("Choose document").setInputFiles({
      name: "rates.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(data),
    });
  await upload("name,rate,fee\nX,-1,2");
  await expect(page.getByText(/Check row/)).toBeVisible();
  await upload("name,rate,fee\nStandard,2.25,5\nBulk,1,0");
  await page.getByText("Standard", { exact: true }).click();
  await next(page);
  await expect(page.locator("output")).toHaveText("PKR 230.00");
  await click(page, "Save draft");
  await page
    .locator(".db-live-tools")
    .getByRole("link", { name: "Booklet pricing", exact: true })
    .click();
  await pick(page, "Editor section", "Customer test");
  await click(page, "Run customer test");
  await expect(page.locator("output")).toContainText("230.00");
  expect(
    await page.evaluate(() => localStorage.getItem("buildkit.onboarding.v1")),
  ).toBeNull();
  await noBrowserStorage(page);
});
test("adaptive branches, backtracking, exit and resume", async ({ page }) => {
  await business(page, "Solar & energy");
  await next(page);
  await expect(page.getByText(/battery backup/)).toBeVisible();
  await click(page, "Yes");
  await click(page, "Back");
  await pick(page, "Industry", "Retail & e-commerce");
  await next(page);
  await page.getByText("Recommend a product", { exact: true }).click();
  await expect(page.getByText("Pricing model")).toHaveCount(0);
  await expect(page.getByText(/battery backup/)).toHaveCount(0);
  await next(page);
  await expect(page.getByText(/Answer the question/)).toBeVisible();
  await click(page, "No");
  await next(page);
  await expect(page.locator(".ob-pick").first()).toContainText(
    "Product finder",
  );
  await click(page, "Save & exit");
  await page.locator(".db-page-heading").getByText("Resume setup").click();
  await expect(page.getByText("Choose a starting point")).toBeVisible();
  await click(page, "See all templates");
  await page.getByText("Eligibility check", { exact: true }).click();
  await next(page);
  await next(page);
  await page.getByLabel("Minimum order (items)").fill("1.5");
  await next(page);
  await expect(page.getByText(/whole number/)).toBeVisible();
  await page.getByLabel("Minimum order (items)").fill("20");
  await next(page);
  await expect(page.locator("output")).toHaveText("Eligible");
});
test("two tabs preserve newer edits and recover", async ({ page, context }) => {
  await business(page, "Events & catering");
  await expect(page.getByText("Workspace sync")).toBeVisible();
  const tab = await context.newPage();
  await expect(page).toHaveURL(/session=/);
  await tab.goto(page.url());
  await expect(tab.getByLabel("Business name")).toHaveValue("Indigo Works");
  await page.getByLabel("Business name").fill("Latest");
  await expect
    .poll(async () => {
      const response = await page.request.get(
        "/api/workspaces/" +
          new URL(page.url()).searchParams.get("workspace") +
          "/discovery-sessions/" +
          new URL(page.url()).searchParams.get("session"),
      );
      return (await response.json()).answers.studio.business;
    })
    .toBe("Latest");
  await tab.getByLabel("Business name").fill("Stale write");
  await expect(tab.getByText("Setup paused")).toBeVisible();
  await click(tab, "Reload saved version");
  await expect(tab.getByLabel("Business name")).toHaveValue("Latest");
});
for (const appearance of ["light", "dark"])
  test(`narrow RTL journey, keyboard and accessibility in ${appearance}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 810 });
    const workspace = await createWorkspace(page);
    const original = await (
      await page.request.get("/api/settings/account")
    ).json();
    const saved = await page.request.patch("/api/settings/account", {
      headers: {
        Origin: "http://127.0.0.1:3097",
        "If-Match": `"${original.revision}"`,
      },
      data: {
        displayName: original.displayName || "Accessibility reviewer",
        preferences: { appearance, language: "ur" },
      },
    });
    expect(saved.ok()).toBe(true);
    try {
      await page.goto("/onboarding?workspace=" + workspace);
      await expect(page.locator("html")).toHaveAttribute(
        "data-appearance",
        appearance,
      );
      await page.addScriptTag({ content: axe.source });
      await page.evaluate(() => (document.documentElement.dir = "rtl"));
      async function check() {
        await page.locator("h1").waitFor();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(320);
        expect(
          await page.evaluate(async () =>
            (await window.axe.run()).violations.map((v) => [
              v.id,
              v.nodes.map((n) => n.target),
            ]),
          ),
        ).toEqual([]);
      }
      await check();
      await click(page, "Get started");
      await page.getByLabel("Business name").fill("ABC");
      await check();
      await pick(page, "Industry", "Logistics & shipping");
      await next(page);
      await page.getByText("Estimate a cost", { exact: true }).click();
      await click(page, "No");
      await check();
      await next(page);
      await page.locator(".ob-pick").first().press("Enter");
      await check();
      await next(page);
      await page.getByLabel("Brand name").fill("ABC");
      await check();
      await next(page);
      const rate = page.getByLabel(/Rate per unit/);
      await rate.click();
      await rate.pressSequentially("5");
      await expect(rate).toHaveValue("5");
      await check();
      await next(page);
      await expect(page.locator("output")).toHaveText("$500.00");
      await check();
    } finally {
      const latest = await (
        await page.request.get("/api/settings/account")
      ).json();
      const restored = await page.request.patch("/api/settings/account", {
        headers: {
          Origin: "http://127.0.0.1:3097",
          "If-Match": `"${latest.revision}"`,
        },
        data: {
          displayName: original.displayName || "Accessibility reviewer",
          preferences: original.preferences,
        },
      });
      expect(restored.ok()).toBe(true);
    }
  });
