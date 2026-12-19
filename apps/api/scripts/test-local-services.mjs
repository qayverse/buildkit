import { spawnSync } from "node:child_process";

const db = new URL(process.env.DATABASE_URL || "");
if (
  db.hostname !== "127.0.0.1" ||
  db.pathname !== "/buildkit_local" ||
  process.env.REDIS_URL !== "redis://127.0.0.1:63799"
)
  throw Error("Service tests require isolated local PostgreSQL and Redis");
const result = spawnSync(
  process.execPath,
  ["node_modules/vitest/vitest.mjs", "run", "--maxWorkers=1", "--no-file-parallelism"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FOUNDATION_DB_TESTS: "true",
      DOCUMENT_WORKER_ENABLED: "false",
      FOUNDATION_REDIS_TESTS: "true",
    },
  },
);
process.exitCode = result.status ?? 1;
