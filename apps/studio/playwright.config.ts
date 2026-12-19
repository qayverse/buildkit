import { defineConfig } from "@playwright/test";
import connected from "./playwright.connected.config";
// Product browser journeys now require the same isolated real API/database as acceptance.
export default defineConfig({
  ...connected,
  testMatch: "**/*.spec.ts",
  outputDir: "../../tmp/studio-tests",
});
