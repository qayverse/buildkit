import { Test } from "@nestjs/testing";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/main";
import { PrismaService } from "../src/prisma/prisma.service";
import { SupabaseJwtVerifier } from "../src/auth/supabase-jwt.verifier";
import { InMemoryPrismaService } from "./helpers/in-memory-prisma";

describe("HTTP foundation and disabled identities", () => {
  it("restricts CORS, bounds JSON and rejects disabled users", async () => {
    vi.stubEnv("CORS_ALLOWED_ORIGINS", "http://127.0.0.1:3000");
    const userId = "11111111-1111-4111-8111-111111111111";
    const memory = new InMemoryPrismaService();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(memory)
      .overrideProvider(SupabaseJwtVerifier)
      .useValue({
        verifyAccessToken: async () => ({
          userId,
          email: "local@example.test",
          expiresAt: new Date(Date.now() + 60000).toISOString(),
        }),
      })
      .compile();
    const app = configureApp(module.createNestApplication());
    await app.init();
    try {
      const cors = await request(app.getHttpServer())
        .options("/api/v1/workspaces")
        .set("Origin", "http://127.0.0.1:3000")
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "idempotency-key");
      expect(cors.headers["access-control-allow-headers"]).toContain(
        "Idempotency-Key",
      );
      const headers = await request(app.getHttpServer()).get("/api/v1/health");
      expect(headers.headers["x-content-type-options"]).toBe("nosniff");
      expect(headers.headers["content-security-policy"]).toBeTruthy();
      const oversized = await request(app.getHttpServer())
        .post("/api/v1/workspaces")
        .send({ text: "x".repeat(270000) });
      expect(oversized.status).toBe(413);
      expect(oversized.body.error.code).toBe("PAYLOAD_TOO_LARGE");
      await memory.user.upsert({
        where: { id: userId },
        create: { id: userId },
        update: {},
      });
      await memory.user.upsert({
        where: { id: userId },
        create: { id: userId },
        update: { disabledAt: new Date() },
      });
      const disabled = await request(app.getHttpServer())
        .get("/api/v1/auth/session")
        .set("Authorization", "Bearer local-test");
      expect(disabled.status).toBe(401);
      expect(disabled.body.error.code).toBe("USER_DISABLED");
    } finally {
      await app.close();
      vi.unstubAllEnvs();
    }
  });
});
