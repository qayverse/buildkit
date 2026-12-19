import { defineConfig } from "@playwright/test";
import base from "./playwright.auth.config";
export default defineConfig({
  ...base,
  testMatch: "**/email-links.integration.ts",
  outputDir: "../../tmp/email-link-tests",
  use: { ...base.use, baseURL: "http://127.0.0.1:3081" },
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3081",
    url: "http://127.0.0.1:3081/sign-in",
    env: {
      STUDIO_ORIGIN: "http://127.0.0.1:3081",
      SUPABASE_URL: "http://127.0.0.1:3082",
      BUILDKIT_API_URL: "http://127.0.0.1:3082",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_link_fixture_only",
    },
  },
});
