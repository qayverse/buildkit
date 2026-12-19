import { defineConfig } from "@playwright/test";
import base from "./playwright.auth.config";
export default defineConfig({
  ...base,
  testMatch: "**/availability.integration.ts",
  outputDir: "../../tmp/availability-tests",
  use: { ...base.use, baseURL: "http://127.0.0.1:3093" },
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3093",
    url: "http://127.0.0.1:3093/sign-in",
    env: {
      STUDIO_ORIGIN: "http://127.0.0.1:3093",
      BUILDKIT_API_URL: "http://127.0.0.1:3092",
      SUPABASE_URL: "http://127.0.0.1:3092",
      SUPABASE_PUBLISHABLE_KEY: "",
    },
  },
});
