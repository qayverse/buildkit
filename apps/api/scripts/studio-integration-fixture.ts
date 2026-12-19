import { Client } from "pg";
import "reflect-metadata";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { exportJWK, generateKeyPair, jwtVerify, SignJWT } from "jose";

async function main(): Promise<void> {
  if (process.env.ENABLE_LOCAL_AUTH_FIXTURE !== "true")
    throw Error("Explicit local fixture opt-in is required");
  const db = new URL(process.env.DATABASE_URL || "");
  if (db.hostname !== "127.0.0.1" || db.pathname !== "/buildkit_local")
    throw Error("Fixture requires the isolated local database");
  process.env.PUBLIC_WIDGET_ORIGIN="http://127.0.0.1:3097";
  process.env.PUBLIC_CDN_ORIGIN="http://127.0.0.1:3097";
  const compiled=process.env.BUILDKIT_FIXTURE_COMPILED === "true";
  const {AppModule}=compiled?await import("../dist/app.module.js"):await import("../src/app.module");
  const {configureApp}=compiled?await import("../dist/main.js"):await import("../src/main");
  const issuer = "http://127.0.0.1:3096/auth/v1";
  process.env.ALLOW_LOCAL_WEBHOOKS = "true";
  // Real Redis limiter behavior is verified independently from UI journeys.
  process.env.RATE_LIMIT_ENABLED = "false";
  process.env.SUPABASE_URL = "http://127.0.0.1:3096";
  process.env.SUPABASE_JWT_ISSUER = issuer;
  process.env.SUPABASE_JWKS_URI = issuer + "/.well-known/jwks.json";
  process.env.SUPABASE_JWT_AUDIENCE = "authenticated";
  const keys = await generateKeyPair("ES256");
  const publicKey = {
    ...(await exportJWK(keys.publicKey)),
    kid: "local-only",
    alg: "ES256",
    use: "sig",
  };
  const users = [
    "owner@example.test",
    "other@example.test",
    "admin@example.test",
  ].map((email) => ({
    id: randomUUID(),
    email,
    aud: "authenticated",
    role: "authenticated",
    created_at: new Date().toISOString(),
    email_confirmed_at: new Date().toISOString(),
  }));
  const refresh = new Map<string, (typeof users)[number]>();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url || "/", issuer);
    function reply(body: unknown, status = 200) {
      response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify(body));
    }
    try {
      if (url.pathname === "/auth/v1/.well-known/jwks.json")
        return reply({ keys: [publicKey] });
      let raw = "";
      for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 8192) return reply({}, 413);
      }
      const body = JSON.parse(raw || "{}");
      if (url.pathname === "/auth/v1/token") {
        const user = body.refresh_token
          ? refresh.get(body.refresh_token)
          : body.password === "Local-only-test-123"
            ? users.find((user) => user.email === body.email)
            : undefined;
        if (!user)
          return reply({ message: "Invalid fixture credentials" }, 400);
        if (user.email === "admin@example.test") {
          const admin = new Client({
            connectionString: process.env.DIRECT_URL,
          });
          await admin.connect();
          try {
            await admin.query("BEGIN");
            await admin.query(
              "INSERT INTO users(id,email,updated_at) VALUES($1,$2,now()) ON CONFLICT(id) DO NOTHING",
              [user.id, user.email],
            );
            await admin.query(
              "INSERT INTO buildkit_private.platform_admins(user_id,role) VALUES($1,'operator') ON CONFLICT(user_id) DO NOTHING",
              [user.id],
            );
            await admin.query(
              "UPDATE buildkit_private.support_grants SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
              [user.id],
            );
            const scope = await admin.query<{ id: string }>(
              "SELECT id FROM workspaces WHERE created_by_user_id=$1 ORDER BY created_at DESC LIMIT 1",
              [users[0].id],
            );
            await admin.query(
              "INSERT INTO buildkit_private.support_grants(id,user_id,workspace_ids,reason,expires_at) VALUES($1,$2,$3,'Isolated signed-auth browser verification',now()+interval '1 hour')",
              [randomUUID(), user.id, scope.rows.map((row) => row.id)],
            );
            await admin.query("COMMIT");
          } catch (error) {
            await admin.query("ROLLBACK");
            throw error;
          } finally {
            await admin.end();
          }
        }
        const token = await new SignJWT({
          email: user.email,
          role: "authenticated",
          aal: user.email === "admin@example.test" ? "aal2" : "aal1",
        })
          .setProtectedHeader({ alg: "ES256", kid: "local-only" })
          .setSubject(user.id)
          .setAudience("authenticated")
          .setIssuer(issuer)
          .setIssuedAt()
          .setExpirationTime("1h")
          .sign(keys.privateKey);
        const refreshToken = randomUUID();
        refresh.set(refreshToken, user);
        return reply({
          access_token: token,
          refresh_token: refreshToken,
          token_type: "bearer",
          expires_in: 3600,
          user,
        });
      }
      if (url.pathname === "/auth/v1/user") {
        const token =
          request.headers.authorization?.replace(/^Bearer /, "") || "";
        const { payload } = await jwtVerify(token, keys.publicKey, {
          issuer,
          audience: "authenticated",
        });
        const user = users.find((user) => user.id === payload.sub);
        return user ? reply(user) : reply({}, 401);
      }
      if (url.pathname === "/auth/v1/logout") return reply({});
      reply({}, 404);
    } catch {
      reply({}, 401);
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(3096, "127.0.0.1", resolve);
  });
  const app = configureApp(
    await NestFactory.create(AppModule, { bodyParser: false, logger: false }),
  );
  await app.listen(3095, "127.0.0.1");
  const stop = async () => {
    await app.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.log(
    "Local signed-auth fixture and real NestJS/PostgreSQL API ready on loopback",
  );
}
void main().catch(() => {
  console.error(
    "Local fixture failed. Check isolated services and configuration.",
  );
  process.exitCode = 1;
});
