import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (
  process.env.CI !== "true" ||
  process.env.GITHUB_ACTIONS !== "true" ||
  existsSync(".env")
)
  throw Error(
    "Fresh GitHub Actions checkout required; existing env files are never overwritten",
  );
const direct = new URL(process.env.DIRECT_URL ?? "");
if (direct.hostname !== "127.0.0.1" || direct.pathname !== "/buildkit_local")
  throw Error("Isolated CI database only");
const app = new URL(direct);
app.username = "buildkit_app";
app.password = randomBytes(24).toString("hex");
app.search = "?schema=public";
writeFileSync(
  ".env",
  `NODE_ENV=development\nDIRECT_URL=${direct.href}\nDATABASE_URL=${app.href}\nREDIS_URL=redis://127.0.0.1:63799\nRATE_LIMIT_ENABLED=false\nDOCUMENT_WORKER_ENABLED=false\nSTORAGE_DRIVER=local\nALLOW_LOCAL_WEBHOOKS=true\nBILLING_PROVIDER=local\nNOTIFICATION_SIGNING_KEY=${randomBytes(32).toString("hex")}\nBILLING_WEBHOOK_SECRET=${randomBytes(32).toString("hex")}\n`,
  { mode: 0o600, flag: "wx" },
);
console.log("Isolated CI configuration written; credentials are not printed.");
