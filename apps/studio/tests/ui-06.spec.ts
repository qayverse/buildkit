import { test, expect } from "@playwright/test";
import {
  createWorkspace,
  createTool,
  pick,
  origin,
  noBrowserStorage,
} from "./live-workspace";
test("build, reorder, undo, recover and simulate without changing the saved draft", async ({
  page,
}) => {
  const workspace = await createWorkspace(page);
  const tool = await createTool(page, workspace, "Parcel");
  const api = `/api/workspaces/${workspace}/widgets/${tool.id}`;
  await page.goto(`/builder?workspace=${workspace}&tool=${tool.id}`);
  await page.getByRole("button", { name: "Add question", exact: true }).click();
  await page.getByLabel("Question label", { exact: true }).fill("City");
  await pick(page, "Input type", "text");
  await page
    .getByRole("button", { name: "Move question up", exact: true })
    .click();
  const questions = page
    .getByRole("heading", { name: "Questions", exact: true })
    .locator("..");
  await expect(questions.getByRole("button").first()).toHaveText("City");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(questions.getByRole("button").first()).toHaveText(
    "Quantity (copies)",
  );
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(questions.getByRole("button").first()).toHaveText("City");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await page.reload();
  await expect(questions.getByRole("button").first()).toHaveText("City");
  const before = await (await page.request.get(api)).json();
  const sections = before.config.fields.map(
    (f: { id: string }, index: number) => ({
      id: `step_${index}`,
      title: `Step ${index + 1}`,
      fieldIds: [f.id],
    }),
  );
  const saved = await page.request.patch(api + "/draft", {
    headers: { Origin: origin, "If-Match": `"${before.revision}"` },
    data: { ...before.config, sections },
  });
  expect(saved.status()).toBe(200);
  await page.reload();
  const baseline = await (await page.request.get(api)).json();
  await pick(page, "Editor section", "Customer test");
  await page.getByLabel("City", { exact: true }).fill("Karachi");
  await page.getByLabel("Quantity (copies)", { exact: true }).fill("10");
  await page
    .getByRole("button", { name: "Run customer test", exact: true })
    .click();
  await expect(page.locator("output")).toHaveText("$12.00");
  expect(await (await page.request.get(api)).json()).toEqual(baseline);
  await noBrowserStorage(page);
});
test("missing tool and stale tabs protect newer saved edits", async ({
  page,
  context,
}) => {
  const workspace = await createWorkspace(page);
  await page.goto(
    `/builder?workspace=${workspace}&tool=${crypto.randomUUID()}`,
  );
  await expect(page.locator("main [role=alert]")).toBeVisible();
  const tool = await createTool(page, workspace);
  const path = `/workspaces/builder?workspace=${workspace}&tool=${tool.id}`;
  await page.goto(path);
  const other = await context.newPage();
  await other.goto(path);
  await page
    .getByRole("button", { name: "Quantity (copies)", exact: true })
    .click();
  await other
    .getByRole("button", { name: "Quantity (copies)", exact: true })
    .click();
  await page
    .getByLabel("Question label", { exact: true })
    .fill("Latest quantity");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("All changes saved");
  await other
    .getByLabel("Question label", { exact: true })
    .fill("Stale quantity");
  await other
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(
    other.getByRole("heading", { name: "A newer draft exists", exact: true }),
  ).toBeVisible();
  await other
    .getByRole("button", { name: "Load latest saved version", exact: true })
    .click();
  await expect(
    other.getByRole("button", { name: "Latest quantity", exact: true }),
  ).toBeVisible();
});
