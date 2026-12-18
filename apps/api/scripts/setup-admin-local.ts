import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { z } from "zod";
async function main() {
  const url = new URL(process.env.DIRECT_URL ?? "");
  if (
    process.env.NODE_ENV === "production" ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== "/buildkit_local"
  )
    throw Error("Local database only");
  const user = z.uuid().parse(process.env.LOCAL_PLATFORM_ADMIN_USER_ID);
  const ids = z
    .array(z.uuid())
    .max(50)
    .parse(
      (process.env.LOCAL_PLATFORM_WORKSPACE_IDS ?? "")
        .split(",")
        .filter(Boolean),
    );
  const role = z
    .enum(["support", "operator"])
    .parse(process.env.LOCAL_PLATFORM_ROLE ?? "support");
  const reason = z
    .string()
    .min(5)
    .max(1000)
    .parse(
      process.env.LOCAL_PLATFORM_REASON ??
        "Local platform administration verification",
    );
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    await client.query("BEGIN");
    if (
      !(
        await client.query(
          "SELECT id FROM users WHERE id=$1 AND disabled_at IS NULL",
          [user],
        )
      ).rowCount
    )
      throw Error("Sign in once before provisioning the local role");
    if (
      (
        await client.query(
          "SELECT id FROM workspaces WHERE id=ANY($1::uuid[])",
          [ids],
        )
      ).rowCount !== ids.length
    )
      throw Error("Unknown workspace in support scope");
    await client.query(
      "INSERT INTO buildkit_private.platform_admins(user_id,role) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET role=$2,disabled_at=NULL",
      [user, role],
    );
    await client.query(
      "UPDATE buildkit_private.support_grants SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
      [user],
    );
    const grant = randomUUID();
    await client.query(
      "INSERT INTO buildkit_private.support_grants(id,user_id,workspace_ids,reason,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')",
      [grant, user, ids, reason],
    );
    await client.query(
      "INSERT INTO buildkit_private.admin_audit(actor_id,grant_id,action,reason) VALUES($1,$2,'grant.provisioned',$3)",
      [user, grant, reason],
    );
    await client.query("COMMIT");
    console.log(
      "Local platform role and one-hour support grant configured; verified aal2 still required.",
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
void main().catch(() => {
  console.error(
    "Local platform setup failed. Check local IDs, scope and database configuration.",
  );
  process.exitCode = 1;
});
