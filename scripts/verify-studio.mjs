import { spawnSync } from "node:child_process";

// Run from the repository root. The build supplies the production browser server.
const steps = [
  ["lint:studio"],
  ["typecheck:studio"],
  ["build:studio"],
  ["--filter", "studio", "exec", "playwright", "test", "--reporter=list"],
  [
    "--filter",
    "studio",
    "exec",
    "playwright",
    "test",
    "--config",
    "playwright.auth.config.ts",
    "--reporter=list",
  ],
  ["audit", "--prod"],
];

for (const arguments_ of steps) {
  console.log(`\nRunning pnpm ${arguments_.join(" ")}`);
  const result = spawnSync(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    arguments_,
    {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        STUDIO_BROWSER: process.env.STUDIO_BROWSER || "chrome",
      },
    },
  );
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status || 1);
}
