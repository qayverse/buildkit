import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
if (!existsSync(resolve(root, "apps/api/package.json")))
  throw Error("Run from the BuildKit repository root");
const password = randomBytes(24).toString("hex");
const runtimePassword = randomBytes(24).toString("hex");
const files = {
  ".env.local-services": `LOCAL_POSTGRES_PASSWORD=${password}\nLOCAL_APP_PASSWORD=${runtimePassword}\n`,
  "apps/api/.env": `NODE_ENV=development\nPORT=3001\nDATABASE_URL=postgresql://buildkit_app:${runtimePassword}@127.0.0.1:54329/buildkit_local?schema=public\nDIRECT_URL=postgresql://buildkit_migrator:${password}@127.0.0.1:54329/buildkit_local?schema=public\nREDIS_URL=redis://127.0.0.1:63799\nRATE_LIMIT_ENABLED=true\nSTORAGE_DRIVER=local\nDOCUMENT_WORKER_ENABLED=true\nAPI_PUBLIC_URL=http://127.0.0.1:3001\nLOCAL_UPLOAD_ROOT=../../tmp/private-uploads\nOPENAPI_ENABLED=true\nCORS_ALLOWED_ORIGINS=http://127.0.0.1:3000,http://localhost:3000\n# Hosted Supabase credentials are deferred.\nSUPABASE_URL=\nSUPABASE_JWT_ISSUER=\nSUPABASE_JWT_AUDIENCE=authenticated\nSUPABASE_JWKS_URI=\n`,
  "apps/studio/.env.local":
    "STUDIO_ORIGIN=http://127.0.0.1:3000\nBUILDKIT_API_URL=http://127.0.0.1:3001\nSUPABASE_URL=\nSUPABASE_PUBLISHABLE_KEY=\n",
};
const existing = Object.keys(files).filter((name) =>
  existsSync(resolve(root, name)),
);
if (existing.length && existing.length !== Object.keys(files).length)
  throw Error(
    "Partial local configuration exists. Preserve it and reconcile the missing files before retrying.",
  );
for (const [name, contents] of Object.entries(files)) {
  if (existsSync(resolve(root, name))) {
    console.log(`Preserved ${name}`);
    continue;
  }
  mkdirSync(resolve(root, name, ".."), { recursive: true });
  writeFileSync(resolve(root, name), contents, { flag: "wx", mode: 0o600 });
  console.log(`Created ${name}`);
}
