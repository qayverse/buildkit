import { Client } from "pg";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
async function main() {
  const adminUrl = process.env.DIRECT_URL;
  if (!adminUrl) throw Error("DIRECT_URL required");
  const admin = new URL(adminUrl);
  if (admin.hostname !== "127.0.0.1" || admin.pathname !== "/buildkit_local")
    throw Error("Local database only");
  const saved = existsSync(".env.worker")
    ? parseEnv(readFileSync(".env.worker", "utf8"))
    : {};
  const password = saved.WORKER_DATABASE_URL
    ? decodeURIComponent(new URL(saved.WORKER_DATABASE_URL).password)
    : randomBytes(24).toString("hex");
  const key = saved.NOTIFICATION_SIGNING_KEY ?? randomBytes(32).toString("hex");
  const workerUrl = new URL(adminUrl);
  workerUrl.username = "buildkit_delivery_worker";
  workerUrl.password = password;
  workerUrl.searchParams.delete("schema");
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const role = await client.query(
      "SELECT 1 FROM pg_roles WHERE rolname='buildkit_delivery_worker'",
    );
    const statement = await client.query<{ sql: string }>(
      "SELECT format('" +
        (role.rowCount ? "ALTER" : "CREATE") +
        " ROLE buildkit_delivery_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD %L',$1::text) AS sql",
      [password],
    );
    await client.query(statement.rows[0]!.sql);
    await client.query(
      "GRANT CONNECT ON DATABASE buildkit_local TO buildkit_delivery_worker",
    );
    await client.query(
      "GRANT USAGE ON SCHEMA buildkit_delivery TO buildkit_delivery_worker",
    );
    await client.query(
      "GRANT EXECUTE ON FUNCTION buildkit_delivery.claim(integer),buildkit_delivery.payload(uuid,uuid),buildkit_delivery.finish(uuid,uuid,boolean),buildkit_delivery.schedule_digests(),buildkit_delivery.claim_digest(integer),buildkit_delivery.digest_payload(uuid,uuid),buildkit_delivery.claim_invitation(integer),buildkit_delivery.invitation_payload(uuid,uuid),buildkit_delivery.finish_invitation(uuid,uuid,boolean,integer),buildkit_delivery.claim_webhook(integer),buildkit_delivery.webhook_payload(uuid,uuid),buildkit_delivery.finish_webhook(uuid,uuid,boolean,integer),buildkit_delivery.claim_deletion(integer),buildkit_delivery.deletion_payload(uuid,uuid),buildkit_delivery.finish_deletion(uuid,uuid,boolean) TO buildkit_delivery_worker",
    );
  } finally {
    await client.end();
  }
  const apiEnv = readFileSync(".env", "utf8");
  const next =
    apiEnv.replace(/^NOTIFICATION_SIGNING_KEY=.*\r?\n?/m, "").trimEnd() +
    "\nNOTIFICATION_SIGNING_KEY=" +
    key +
    "\n";
  writeFileSync(".env", next, { mode: 0o600 });
  writeFileSync(
    ".env.worker",
    "NODE_ENV=development\nWORKER_DATABASE_URL=" +
      workerUrl.toString() +
      "\nREDIS_URL=" +
      process.env.REDIS_URL +
      "\nNOTIFICATION_SIGNING_KEY=" +
      key +
      "\nNOTIFICATION_DELIVERY_MODE=capture\nNOTIFICATION_CAPTURE_ROOT=../../tmp/notification-mailbox\nSTUDIO_ORIGIN=http://127.0.0.1:3000\nAPI_PUBLIC_URL=http://127.0.0.1:3001\nALLOW_LOCAL_WEBHOOKS=true\n",
    { mode: 0o600 },
  );
  console.log(
    "Restricted local notification worker configured. Secrets remain untracked.",
  );
}
void main().catch(() => {
  console.error("Notification setup failed. Check local migration state.");
  process.exitCode = 1;
});
