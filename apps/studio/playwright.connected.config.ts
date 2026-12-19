import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const api =
  process.env.BUILDKIT_BACKEND_PATH || resolve(process.cwd(), "../api");
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/connected.integration.ts",
  workers: 1,
  outputDir: "../../tmp/connected-tests",
  timeout: 40000,
  use: {
    baseURL: "http://127.0.0.1:3097",
    channel: process.env.STUDIO_BROWSER || "chrome",
  },
  webServer: [
    {
      command:
        "pnpm exec tsx --env-file=.env scripts/studio-integration-fixture.ts",
      cwd: api,
      url: "http://127.0.0.1:3095/api/v1/health",
      timeout: 60000,
      env: {
        ENABLE_LOCAL_AUTH_FIXTURE: "true",
        ...(process.env.BUILDKIT_FIXTURE_UPLOAD_ROOT
          ? { LOCAL_UPLOAD_ROOT: process.env.BUILDKIT_FIXTURE_UPLOAD_ROOT }
          : {}),
        BUILDKIT_FIXTURE_COMPILED:
          process.env.BUILDKIT_FIXTURE_COMPILED || "false",
        CORS_ALLOWED_ORIGINS: "http://127.0.0.1:3097",
      },
    },
    {
      command: "pnpm start --hostname 127.0.0.1 --port 3097",
      url: "http://127.0.0.1:3097",
      timeout: 60000,
      env: {
        STUDIO_ORIGIN: "http://127.0.0.1:3097",
        BUILDKIT_API_URL: "http://127.0.0.1:3095",
        SUPABASE_URL: "http://127.0.0.1:3096",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_fixture_only",
      },
    },
  ],
});
