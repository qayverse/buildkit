import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";

async function main(): Promise<void> {
  if (!process.env.DIRECT_URL) throw Error("DIRECT_URL is required");
  const url = new URL(process.env.DIRECT_URL);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/buildkit_local"
  )
    throw Error("Use the isolated local database environment");
  url.pathname = "/postgres";
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  const database = "buildkit_migration_check";
  try {
    if (
      !(
        await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [
          database,
        ])
      ).rowCount
    )
      await admin.query("CREATE DATABASE buildkit_migration_check");
  } finally {
    await admin.end();
  }
  url.pathname = "/" + database;
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    if (
      (await client.query("SELECT 1 FROM pg_tables WHERE schemaname='public'"))
        .rowCount
    )
      throw Error("Rollback check database must be empty");
    await client.query("BEGIN");
    for (const name of readdirSync(resolve("prisma/migrations"), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort())
      await client.query(
        readFileSync(
          resolve("prisma/migrations", name, "migration.sql"),
          "utf8",
        ),
      );
    if (
      !(
        await client.query(
          "SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='workspaces'",
        )
      ).rowCount
    )
      throw Error("Migration did not create expected tables");
    await client.query("ROLLBACK");
    if (
      (await client.query("SELECT 1 FROM pg_tables WHERE schemaname='public'"))
        .rowCount
    )
      throw Error("Rollback left public tables behind");
    console.log(
      "All foundation migrations applied and transaction rollback restored the empty local test database",
    );
  } finally {
    await client.end();
  }
}
void main().catch(() => {
  console.error(
    "Migration rollback verification failed. Check local database state.",
  );
  process.exitCode = 1;
});
