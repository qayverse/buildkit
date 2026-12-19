import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";

export const FOUNDATION_QUEUE = "buildkit-foundation";
export const MAX_JOB_BYTES = 16384;
export function redisConnection() {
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

@Injectable()
export class JobsService implements OnModuleDestroy {
  private queue: Queue | null = null;
  async enqueueCheck(jobId: string): Promise<string> {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(jobId)) throw Error("Invalid job ID");
    this.queue ??= new Queue(FOUNDATION_QUEUE, {
      connection: redisConnection(),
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
  private readonly inspectionQueues = new Map<string, Queue>();
  async inspect() {
    const records: {
      id: string;
      name: string;
      status: "active" | "degraded";
      detail: string;
      updatedAt: string;
      revision: string;
    }[] = [];
    const metrics: { label: string; value: number; unit: string }[] = [];
    for (const name of [
      FOUNDATION_QUEUE,
      "buildkit-documents",
      "buildkit-notifications",
    ]) {
      let queue = this.inspectionQueues.get(name);
      if (!queue) {
        queue =
          name === FOUNDATION_QUEUE && this.queue
            ? this.queue
            : new Queue(name, { connection: redisConnection() });
        this.inspectionQueues.set(name, queue);
      }
      const counts = await queue.getJobCounts(
        "waiting",
        "active",
        "delayed",
        "failed",
      );
      const failed = await queue.getJobs(["failed"], 0, 19);
      const now = new Date().toISOString();
      metrics.push(
        ...Object.entries(counts).map(([state, value]) => ({
          label: name + " � " + state,
          value,
          unit: "jobs",
        })),
      );
      records.push({
        id: name,
        name,
        status: counts.failed ? "degraded" : "active",
        detail: "Live queue counts; failed payloads withheld",
        updatedAt: now,
        revision: now,
      });
      records.push(
        ...failed.map((job) => ({
          id: "job-" + String(job.id).slice(0, 80),
          name: "Failed job � " + name,
          status: "degraded" as const,
          detail:
            "Attempts: " + job.attemptsMade + ". Payload and stack withheld.",
          updatedAt: new Date(job.finishedOn ?? job.timestamp).toISOString(),
          revision: String(job.attemptsMade),
        })),
      );
    }
    return { records, metrics };
  }
  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      [...this.inspectionQueues.values()]
        .filter((queue) => queue !== this.queue)
        .map((queue) => queue.close()),
    );
    await this.queue?.close();
  }
}
