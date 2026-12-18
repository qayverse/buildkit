import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://127.0.0.1:3091" },
  testMatch: "**/auth.integration.ts",
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3091",
    url: "http://127.0.0.1:3091",
    env: {
      STUDIO_ORIGIN: "http://127.0.0.1:3091",
      SUPABASE_URL: "http://127.0.0.1:3092",
      BUILDKIT_API_URL: "http://127.0.0.1:3092",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
    },
  },
});
