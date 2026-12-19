import { Client } from "pg";
import { spawnSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
async function main() {
  const source = new URL(process.env.DIRECT_URL ?? "");
  if (source.hostname !== "127.0.0.1" || source.pathname !== "/buildkit_local")
    throw Error("Isolated local DB only");
  const binary = (name: string) =>
    process.env.POSTGRES_BIN
      ? join(
          process.env.POSTGRES_BIN,
          name + (process.platform === "win32" ? ".exe" : ""),
        )
      : name;
  const target = "buildkit_restore_check_" + randomUUID().replaceAll("-", "");
  const out = resolve("../../tmp/be15-backup");
  mkdirSync(out, { recursive: true });
  const archive = join(out, "local.dump");
  const env = {
    ...process.env,
    PGHOST: source.hostname,
    PGPORT: source.port || "5432",
    PGUSER: decodeURIComponent(source.username),
    PGPASSWORD: decodeURIComponent(source.password),
    PGDATABASE: "buildkit_local",
  };
  const run = (name: string, args: string[]) => {
    const result = spawnSync(binary(name), args, {
      env,
      encoding: "utf-8",
      timeout: 120000,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    });
    if (result.status !== 0)
      throw Error(
        name + " failed; check installed tools and local database access",
      );
    return result.stdout.trim();
  };
  const admin = new Client({ connectionString: source.href });
  await admin.connect();
  let created = false;
  try {
    await admin.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const tables = await admin.query<{
      table_schema: string;
      table_name: string;
    }>(
      "SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema IN('public','buildkit_private','buildkit_delivery') AND table_type='BASE TABLE' ORDER BY table_schema,table_name",
    );
    const counts: Record<string, number> = {};
    for (const table of tables.rows) {
      if (!/^[a-z_][a-z0-9_]*$/.test(table.table_name))
        throw Error("Unexpected identifier");
      const name = '"' + table.table_schema + '"."' + table.table_name + '"';
      const value = await admin.query<{ n: string }>(
        "SELECT count(*) n FROM " + name,
      );
      counts[table.table_schema + "." + table.table_name] = Number(
        value.rows[0]?.n,
      );
    }
    const snapshot = await admin.query<{ snapshot: string }>(
      "SELECT pg_export_snapshot() AS snapshot",
    );
    const snapshotId = snapshot.rows[0]?.snapshot;
    if (!snapshotId) throw Error();
    const dumpVersion = run("pg_dump", ["--version"]);
    run("pg_dump", [
      "--format=custom",
      "--snapshot=" + snapshotId,
      "--file=" + archive,
    ]);
    await admin.query("COMMIT");
    if (!/^buildkit_restore_check_[0-9a-f]{32}$/.test(target))
      throw Error("Unsafe target");
    await admin.query('CREATE DATABASE "' + target + '"');
    created = true;
    run("pg_restore", [
      "--single-transaction",
      "--no-owner",
      "--dbname=" + target,
      archive,
    ]);
    const restoredUrl = new URL(source.href);
    restoredUrl.pathname = "/" + target;
    const restored = new Client({ connectionString: restoredUrl.href });
    await restored.connect();
    try {
      for (const [name, count] of Object.entries(counts)) {
        const [schema, table] = name.split(".");
        const result = await restored.query<{ n: string }>(
          'SELECT count(*) n FROM "' + schema + '"."' + table + '"',
        );
        if (Number(result.rows[0]?.n) !== count)
          throw Error("Restore count mismatch: " + name);
      }
      const controls = await restored.query<{ n: string }>(
        "SELECT count(*) n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relrowsecurity",
      );
      if (Number(controls.rows[0]?.n) < 20) throw Error("RLS policies missing");
      const fixture = await restored.query<{
        workspace_id: string;
        user_id: string;
      }>(
        "SELECT workspace_id,user_id FROM memberships WHERE status='active' LIMIT 1",
      );
      const row = fixture.rows[0];
      if (!row) throw Error("No isolation fixture to verify");
      const restrictedUrl = new URL(process.env.DATABASE_URL ?? "");
      restrictedUrl.pathname = "/" + target;
      const restricted = new Client({ connectionString: restrictedUrl.href });
      await restricted.connect();
      try {
        const none = await restricted.query<{ n: string }>(
          "SELECT count(*) n FROM workspaces",
        );
        if (Number(none.rows[0]?.n) !== 0)
          throw Error("Restored tenant isolation failed");
        await restricted.query("BEGIN");
        await restricted.query(
          "SELECT set_config('app.user_id',$1,true),set_config('app.workspace_id',$2,true)",
          [row.user_id, row.workspace_id],
        );
        const own = await restricted.query(
          "SELECT id FROM workspaces WHERE id=$1",
          [row.workspace_id],
        );
        if (own.rowCount !== 1) throw Error("Restored owner access failed");
        await restricted.query("ROLLBACK");
      } finally {
        await restricted.end();
      }
      const evidence = {
        tool: dumpVersion,
        archiveSha256: createHash("sha256")
          .update(readFileSync(archive))
          .digest("hex"),
        tablesVerified: Object.keys(counts).length,
        rlsTables: Number(controls.rows[0]?.n),
        rowCountsMatched: true,
        restrictedNoContextDenied: true,
        restrictedOwnerRead: true,
        localOnly: true,
      };
      writeFileSync(
        join(out, "evidence.json"),
        JSON.stringify(evidence, null, 2),
      );
      console.log(JSON.stringify(evidence));
    } finally {
      await restored.end();
    }
  } finally {
    if (created) {
      await admin.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()",
        [target],
      );
      await admin.query('DROP DATABASE "' + target + '"');
    }
    await admin.end();
  }
}
void main().catch(() => {
  console.error(
    "Local backup/restore rehearsal failed. Original database is never dropped.",
  );
  process.exitCode = 1;
});
