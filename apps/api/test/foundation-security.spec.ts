import { describe, expect, it, vi } from "vitest";
import { DistributedRateGuard } from "../src/infrastructure/rate-limit.guard";
import type { ExecutionContext } from "@nestjs/common";
import type { RedisService } from "../src/infrastructure/redis.service";

function context(method = "POST") {
  const headers = new Map<string, unknown>();
  return {
    headers,
    ctx: {
      switchToHttp: () => ({
        getRequest: () => ({
          path: "/api/v1/workspaces",
          method,
          ip: "127.0.0.1",
          socket: {},
        }),
        getResponse: () => ({
          setHeader: (key: string, value: unknown) => headers.set(key, value),
        }),
      }),
    } as ExecutionContext,
  };
}
describe("distributed request verification", () => {
  it("returns 429 with bounded Retry-After after the write quota", async () => {
    vi.stubEnv("RATE_LIMIT_ENABLED", "true");
    const evalCommand = vi.fn().mockResolvedValue([31, 12001]);
    const guard = new DistributedRateGuard({
      ready: async () => ({ eval: evalCommand }),
    } as unknown as RedisService);
    const { ctx, headers } = context();
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 429 });
    expect(headers.get("Retry-After")).toBe(13);
    expect(evalCommand).toHaveBeenCalledOnce();
    vi.unstubAllEnvs();
  });
  it("fails closed on Redis outage", async () => {
    vi.stubEnv("RATE_LIMIT_ENABLED", "true");
    const guard = new DistributedRateGuard({
      ready: async () => {
        throw Error("offline");
      },
    } as unknown as RedisService);
    const { ctx, headers } = context();
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ status: 503 });
    expect(headers.get("Retry-After")).toBe(5);
    vi.unstubAllEnvs();
  });
});
