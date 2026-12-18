import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";

export const FOUNDATION_QUEUE = "buildkit-foundation";
export const MAX_JOB_BYTES = 16384;
@Injectable()
export class JobsService implements OnModuleDestroy {
  private queue: Queue | null = null;
  private connection() {
    if (!process.env.REDIS_URL) throw Error("Redis is not configured");
    const url = new URL(process.env.REDIS_URL);
    return {
      host: url.hostname,
      port: Number(url.port || 6379),
      username: url.username || undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      tls: url.protocol === "rediss:" ? {} : undefined,
      connectTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    };
  }
  async enqueueCheck(jobId: string): Promise<string> {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(jobId)) throw Error("Invalid job ID");
    this.queue ??= new Queue(FOUNDATION_QUEUE, {
      connection: this.connection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
    const payload = { version: 1, requestedAt: new Date().toISOString() };
    if (Buffer.byteLength(JSON.stringify(payload)) > MAX_JOB_BYTES)
      throw Error("Job payload exceeds limit");
    const job = await this.queue.add("health-check", payload, { jobId });
    return job.id!;
  }
  async onModuleDestroy(): Promise<void> {
    await this.queue?.close();
  }
}
