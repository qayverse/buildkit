import { Client } from "pg";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { configuredCatalogue } from "../src/billing/local-catalogue";
async function main() {
  const url = new URL(process.env.DIRECT_URL ?? "");
  const local =
    process.env.NODE_ENV !== "production" &&
    url.hostname === "127.0.0.1" &&
    url.pathname === "/buildkit_local";
  if (!local && process.env.BILLING_CATALOG_APPROVED !== "true")
    throw Error("Explicit isolated local database required");
  const client = new Client({ connectionString: process.env.DIRECT_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const plan of configuredCatalogue())
      await client.query(
        "INSERT INTO billing_plans(id,name,description,currency,monthly,yearly,features,limits,fixture) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,currency=EXCLUDED.currency,monthly=EXCLUDED.monthly,yearly=EXCLUDED.yearly,features=EXCLUDED.features,limits=EXCLUDED.limits,fixture=EXCLUDED.fixture",
        [
          plan.id,
          plan.name,
          plan.description,
          plan.currency,
          plan.monthly,
          plan.yearly,
          JSON.stringify(plan.features),
          JSON.stringify(plan.limits),
          local,
        ],
      );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
  if (!local) {
    console.log(
      "Approved commercial billing catalogue configured. No checkout was created.",
    );
    return;
  }
  const file = ".env";
  let env = readFileSync(file, "utf8");
  if (!/^BILLING_WEBHOOK_SECRET=.+/m.test(env))
    env += "\nBILLING_WEBHOOK_SECRET=" + randomBytes(32).toString("hex") + "\n";
  if (!/^BILLING_PROVIDER=/m.test(env)) env += "BILLING_PROVIDER=local\n";
  writeFileSync(file, env, { mode: 0o600 });
  console.log(
    "Local billing fixtures configured. No production pricing, card collection or real charges enabled.",
  );
}
void main().catch(() => {
  console.error(
    "Local billing setup failed; verify local migrations and configuration.",
  );
  process.exitCode = 1;
});
