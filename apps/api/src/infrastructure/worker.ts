import { Worker } from "bullmq";
import { FOUNDATION_QUEUE } from "./jobs.service";

export function startFoundationWorker(urlValue: string): Worker {
  const url = new URL(urlValue);
  if (!["redis:", "rediss:"].includes(url.protocol))
    throw Error("Invalid Redis URL");
  const worker = new Worker(
    FOUNDATION_QUEUE,
    async (job) => {
      if (job.name !== "health-check" || job.data.version !== 1)
        throw Error("Unsupported foundation job");
      return { ok: true, version: 1 };
    },
    {
      connection: {
        host: url.hostname,
        port: Number(url.port || 6379),
        username: url.username || undefined,
        password: url.password ? decodeURIComponent(url.password) : undefined,
        tls: url.protocol === "rediss:" ? {} : undefined,
        maxRetriesPerRequest: null,
      },
      concurrency: 2,
      limiter: { max: 10, duration: 1000 },
    },
  );
  worker.on("error", () => {
    /* BullMQ retains failed jobs for inspection. */
  });
  return worker;
}

if (require.main === module) {
  if (!process.env.REDIS_URL) throw Error("REDIS_URL is required");
  const worker = startFoundationWorker(process.env.REDIS_URL);
  const stop = async () => {
    await worker.close();
    process.exitCode = 0;
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
