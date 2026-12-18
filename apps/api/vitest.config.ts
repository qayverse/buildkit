import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { RATE_LIMIT_ENABLED: "false" },
    globals: true,
    environment: "node",
    include: ["test/**/*.spec.ts", "src/**/*.spec.ts"],
  },
});
