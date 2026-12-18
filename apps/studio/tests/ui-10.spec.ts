import { test, expect } from "@playwright/test";
import { defaults, initial, storageKey } from "../src/app/model";

test("customer quote, contact confirmation and duplicate protection", async ({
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
            id: "quote",
            name: "Print quote",
            rate: "2",
            fee: "1",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/customer?id=quote");
  await page.getByLabel("Quantity").fill("3");
  await page.getByRole("button", { name: "See result" }).click();
  await expect(page.locator("output")).toHaveText("$7.00");
  await page.getByLabel("Name").fill("Alex");
  await page.getByLabel("Email").fill("alex@example.com");
  await page.getByLabel(/I agree to be contacted/).check();
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("status")).toContainText("saved on this device");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("buildkit.customer.requests.v1") ?? "[]",
        ).length,
    ),
  ).toBe(1);
  await expect(
    page.getByRole("button", { name: "Submit request" }),
  ).toHaveCount(0);
});

test("five languages, RTL and narrow widget", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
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
            id: "quote",
            name: "Print quote",
            live: false,
            views: 0,
            leads: 0,
          },
        ],
      },
    },
  );
  await page.goto("/customer?id=quote");
  for (const language of ["en", "ur", "es", "nl", "ar"]) {
    await page.getByLabel("Language").selectOption(language);
    await expect(page.locator(".cw")).toHaveAttribute("lang", language);
    await expect(page.locator(".cw")).toHaveAttribute(
      "dir",
      ["ur", "ar"].includes(language) ? "rtl" : "ltr",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  }
});
