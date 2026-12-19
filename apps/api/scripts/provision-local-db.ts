import { Client } from "pg";

export async function provisionLocalDatabase(
  adminUrl: string,
  appUrl: string,
): Promise<void> {
  const admin = new URL(adminUrl);
  const app = new URL(appUrl);
  if (
    !["localhost", "127.0.0.1"].includes(admin.hostname) ||
    !["localhost", "127.0.0.1"].includes(app.hostname) ||
    admin.pathname !== "/buildkit_local" ||
    app.pathname !== admin.pathname ||
    app.hostname !== admin.hostname ||
    app.port !== admin.port ||
    app.username !== "buildkit_app"
  )
    throw Error(
      "Provisioning is restricted to the local buildkit_local database and buildkit_app role",
    );
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const password = decodeURIComponent(app.password);
    if (password.length < 24)
      throw Error(
        "Use a random application password of at least 24 characters",
      );
    const quoted = await client.query<{ statement: string }>(
      "SELECT format('CREATE ROLE buildkit_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD %L', $1::text) AS statement",
      [password],
    );
    const role = await client.query(
      "SELECT 1 FROM pg_roles WHERE rolname='buildkit_app'",
    );
    if (!role.rowCount) await client.query(quoted.rows[0]!.statement);
    else {
      const update = await client.query<{ statement: string }>(
        "SELECT format('ALTER ROLE buildkit_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD %L', $1::text) AS statement",
        [password],
      );
      await client.query(update.rows[0]!.statement);
    }
    await client.query(
      "GRANT CONNECT ON DATABASE buildkit_local TO buildkit_app",
    );
    await client.query(
      "GRANT USAGE ON SCHEMA public, buildkit_private TO buildkit_app",
    );
    await client.query(
      "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO buildkit_app",
    );
    await client.query("REVOKE ALL ON _prisma_migrations FROM buildkit_app");
    await client.query(
      "GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA buildkit_private TO buildkit_app",
    );
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  if (!process.env.DIRECT_URL || !process.env.DATABASE_URL)
    throw Error("DIRECT_URL and DATABASE_URL are required");
  void provisionLocalDatabase(
    process.env.DIRECT_URL,
    process.env.DATABASE_URL,
  ).catch(() => {
    console.error(
      "Local role provisioning failed. Check local migration state and environment configuration.",
    );
    process.exitCode = 1;
  });
}
