import { test, expect } from "@playwright/test";
if (process.env.BUILDKIT_TEST_BROWSER)
  test.use({
    launchOptions: { executablePath: process.env.BUILDKIT_TEST_BROWSER },
  });
test("review a rate file and keep the assistant usable on small screens", async ({
  page,
}) => {
  let unavailable = true;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/settings/account"))
      return route.fulfill({
        json: { preferences: { appearance: "light", language: "en" } },
      });
    if (path.endsWith("/settings"))
      return route.fulfill({
        json: { role: "owner", profile: {}, workspace: { name: "Example" } },
      });
    if (path.endsWith("/rate-cards") && unavailable) {
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto(
    "http://127.0.0.1:3000/workspaces/resources?workspace=cba74d46-4ac3-41c2-bba6-985e799115d5",
  );
  await expect(
    page.getByRole("button", { name: "Retry", exact: true }),
  ).toBeVisible();
  unavailable = false;
  await page
    .getByRole("button", { name: "Retry", exact: true })
    .first()
    .click();
  await expect(page.getByText("No rate cards yet")).toBeVisible();
  const zone = page.locator(".rate-picker");
  const files = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["hello"], "invalid.txt"));
    return transfer;
  });
  await zone.dispatchEvent("drop", { dataTransfer: files });
  await expect(
    page.getByText("Choose a CSV, XLSX or text PDF file."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Catering", exact: true }).click();
  await expect(
    page.getByLabel("Describe your tool", { exact: true }),
  ).toHaveValue(/guest count/);
  await expect(page.getByLabel(/Use one AI credit/)).not.toBeChecked();
  const picker = page.getByLabel("Choose rate card", { exact: true });
  await picker.setInputFiles({
    name: "empty.csv",
    mimeType: "text/csv",
    buffer: Buffer.alloc(0),
  });
  await expect(page.getByText(/Choose a non-empty file/)).toBeVisible();
  await page
    .getByLabel("Describe your tool", { exact: true })
    .fill("Print leaflets");
  await expect(
    page.getByLabel("What prices or rules should we use?"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate proposal" }),
  ).toBeDisabled();
  await page.evaluate(
    () => (document.documentElement.dataset.appearance = "dark"),
  );
  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 812 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});
