import { randomUUID, createHash } from "node:crypto";
import type { ExecutionContext } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Queue, QueueEvents, type Worker } from "bullmq";
import { RedisService } from "../src/infrastructure/redis.service";
import { DistributedRateGuard } from "../src/infrastructure/rate-limit.guard";
import {
  FOUNDATION_QUEUE,
  JobsService,
} from "../src/infrastructure/jobs.service";
import { startFoundationWorker } from "../src/infrastructure/worker";

describe.skipIf(process.env.FOUNDATION_REDIS_TESTS !== "true")(
  "real local Redis foundation",
  () => {
    let redis: RedisService;
    beforeAll(() => {
      if (process.env.REDIS_URL !== "redis://127.0.0.1:63799")
        throw Error("Use the isolated local Redis test endpoint");
      redis = new RedisService();
    });
    afterAll(async () => {
      await redis?.onModuleDestroy();
      vi.unstubAllEnvs();
    });
    it("shares limits across instances and sets Retry-After", async () => {
      vi.stubEnv("RATE_LIMIT_ENABLED", "true");
      const ip = "test-" + randomUUID();
      const headers = new Map<string, unknown>();
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            path: "/api/v1/workspaces",
            method: "POST",
            ip,
            socket: {},
          }),
          getResponse: () => ({
            setHeader: (key: string, value: unknown) => headers.set(key, value),
          }),
        }),
      } as ExecutionContext;
      const one = new DistributedRateGuard(redis),
        two = new DistributedRateGuard(redis);
      try {
        for (let i = 0; i < 30; i++)
          expect(await (i % 2 ? one : two).canActivate(context)).toBe(true);
        await expect(two.canActivate(context)).rejects.toMatchObject({
          status: 429,
        });
        expect(Number(headers.get("Retry-After"))).toBeGreaterThan(0);
      } finally {
        const client = await redis.ready();
        await client.del(
          "buildkit:limit:write:" +
            createHash("sha256").update(ip).digest("hex"),
        );
        vi.unstubAllEnvs();
      }
    });
    it("runs a bounded BullMQ job once under a duplicate job ID", async () => {
      const worker: Worker = startFoundationWorker(process.env.REDIS_URL!);
      const events = new QueueEvents(FOUNDATION_QUEUE, {
        connection: { host: "127.0.0.1", port: 63799 },
      });
      const queue = new Queue(FOUNDATION_QUEUE, {
        connection: { host: "127.0.0.1", port: 63799 },
      });
      const jobs = new JobsService();
      const id = "foundation-" + randomUUID();
      try {
        await worker.waitUntilReady();
        await events.waitUntilReady();
        expect(await jobs.enqueueCheck(id)).toBe(id);
        expect(await jobs.enqueueCheck(id)).toBe(id);
        const job = await queue.getJob(id);
        expect(job).toBeTruthy();
        expect(await job!.waitUntilFinished(events, 10000)).toEqual({
          ok: true,
          version: 1,
        });
        expect((await queue.getJob(id))?.attemptsMade).toBe(1);
        await job!.remove();
      } finally {
        await jobs.onModuleDestroy();
        await events.close();
        await queue.close();
        await worker.close();
      }
    }, 20000);
    it("enforces separate admin read/write limits across instances", async () => {
      vi.stubEnv("RATE_LIMIT_ENABLED", "true");
      const ip = "admin-limit-" + randomUUID();
      const headers = new Map<string, unknown>();
      const one = new DistributedRateGuard(redis),
        two = new DistributedRateGuard(redis);
      try {
        for (const [method, limit] of [
          ["POST", 10],
          ["GET", 30],
        ] as const) {
          const context = {
            switchToHttp: () => ({
              getRequest: () => ({
                path: "/api/v1/admin",
                method,
                ip,
                socket: {},
              }),
              getResponse: () => ({
                setHeader: (key: string, value: unknown) =>
                  headers.set(key, value),
              }),
            }),
          } as ExecutionContext;
          for (let index = 0; index < limit; index++)
            expect(await (index % 2 ? one : two).canActivate(context)).toBe(
              true,
            );
          await expect(one.canActivate(context)).rejects.toMatchObject({
            status: 429,
          });
          expect(Number(headers.get("Retry-After"))).toBeGreaterThan(0);
        }
      } finally {
        const identity = createHash("sha256").update(ip).digest("hex");
        await (
          await redis.ready()
        ).del(
          "buildkit:limit:admin-write:" + identity,
          "buildkit:limit:admin-read:" + identity,
        );
        vi.unstubAllEnvs();
      }
    });
    it("shares public evaluation and submission caps across instances", async () => {
      vi.stubEnv("RATE_LIMIT_ENABLED", "true");
      const ip = "public-release-" + randomUUID(),
        headers = new Map<string, unknown>(),
        one = new DistributedRateGuard(redis),
        two = new DistributedRateGuard(redis);
      try {
        for (const [path, limit] of [
          ["/api/v1/public/widgets/release/evaluate", 60],
          ["/api/v1/public/widgets/release/submissions", 15],
        ] as const) {
          const context = {
            switchToHttp: () => ({
              getRequest: () => ({ path, method: "POST", ip, socket: {} }),
              getResponse: () => ({
                setHeader: (key: string, value: unknown) =>
                  headers.set(key, value),
              }),
            }),
          } as ExecutionContext;
          for (let i = 0; i < limit; i++)
            expect(await (i % 2 ? one : two).canActivate(context)).toBe(true);
          await expect(one.canActivate(context)).rejects.toMatchObject({
            status: 429,
          });
          expect(Number(headers.get("Retry-After"))).toBeGreaterThan(0);
        }
      } finally {
        const id = createHash("sha256").update(ip).digest("hex");
        await (
          await redis.ready()
        ).del(
          "buildkit:limit:public-evaluation:" + id,
          "buildkit:limit:public-submission:" + id,
        );
        vi.unstubAllEnvs();
      }
    });
    it("fails closed when the real Redis connection cannot be established", async () => {
      vi.stubEnv("RATE_LIMIT_ENABLED", "true");
      vi.stubEnv("REDIS_URL", "redis://127.0.0.1:63998");
      const unavailable = new RedisService();
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            path: "/api/v1/workspaces",
            method: "POST",
            ip: "outage-test",
            socket: {},
          }),
          getResponse: () => ({ setHeader: () => undefined }),
        }),
      } as ExecutionContext;
      try {
        await expect(
          new DistributedRateGuard(unavailable).canActivate(context),
        ).rejects.toMatchObject({ status: 503 });
      } finally {
        await unavailable.onModuleDestroy();
        vi.unstubAllEnvs();
      }
    });
  },
);
