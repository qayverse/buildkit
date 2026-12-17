import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  outputDir: "../../tmp/studio-tests",
  use: {
    baseURL: "http://127.0.0.1:3091",
    channel: process.env.STUDIO_BROWSER || undefined,
  },
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3091",
    url: "http://127.0.0.1:3091",
    timeout: 60000,
  },
});
