import { Pool } from "pg";
import { Queue, Worker } from "bullmq";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { redisConnection } from "../infrastructure/jobs.service";
import { unsubscribeToken } from "./notification-token";
const QUEUE = "buildkit-notifications";
type Lease = { id: string; lease_token: string; attempts: number };
type Delivery = {
  id: string;
  workspace_id: string;
  email: string;
  preference_id: string;
  token_version: number;
  receipt_code: string;
  total: number;
  currency: string;
};
export async function startNotificationWorker() {
  const url = process.env.WORKER_DATABASE_URL;
  if (!url) throw Error("WORKER_DATABASE_URL is required");
  const pool = new Pool({
    connectionString: url,
    max: 2,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
  });
  const identity = await pool.query<{
    rolname: string;
    rolsuper: boolean;
    rolbypassrls: boolean;
  }>(
    "SELECT rolname,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user",
  );
  if (
    identity.rows[0]?.rolname !== "buildkit_delivery_worker" ||
    identity.rows[0].rolsuper ||
    identity.rows[0].rolbypassrls
  ) {
    await pool.end();
    throw Error(
      "Delivery requires the restricted buildkit_delivery_worker role",
    );
  }
  const queue = new Queue(QUEUE, {
    connection: redisConnection(),
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: 100,
      removeOnFail: 100,
    },
  });
  const worker = new Worker(
    QUEUE,
    async (job) => {
      const { id, lease } = job.data as { id: string; lease: string };
      const result = await pool.query<Delivery>(
        "SELECT * FROM buildkit_delivery.payload($1::uuid,$2::uuid)",
        [id, lease],
      );
      const delivery = result.rows[0];
      if (!delivery) {
        await pool.query(
          "SELECT buildkit_delivery.finish($1::uuid,$2::uuid,false)",
          [id, lease],
        );
        return { cancelled: true };
      }
      try {
        await deliver(delivery);
        await pool.query(
          "SELECT buildkit_delivery.finish($1::uuid,$2::uuid,true)",
          [id, lease],
        );
        return { delivered: true };
      } catch {
        await pool.query(
          "SELECT buildkit_delivery.finish($1::uuid,$2::uuid,false)",
          [id, lease],
        );
        throw Error("DELIVERY_FAILED");
      }
    },
    {
      connection: { ...redisConnection(), maxRetriesPerRequest: null },
      concurrency: 2,
      limiter: { max: 10, duration: 1000 },
    },
  );
  worker.on("error", () =>
    console.error(
      "Notification queue connection failed. Pending deliveries remain in the outbox.",
    ),
  );
  let polling: Promise<void> | null = null,
    stopped = false;
  async function poll() {
    if (stopped || polling) return;
    polling = (async () => {
      const capacity = Math.min(20, 100 - (await queue.getWaitingCount()));
      if (capacity <= 0) return;
      const claimed = await pool.query<Lease>(
        "SELECT * FROM buildkit_delivery.claim($1)",
        [capacity],
      );
      for (const lease of claimed.rows)
        await queue.add(
          "lead-email",
          { id: lease.id, lease: lease.lease_token },
          { jobId: lease.id + "_" + lease.attempts },
        );
    })()
      .catch(() => {
        console.error(
          "Notification dispatch is unavailable. Leases will be retried.",
        );
      })
      .finally(() => {
        polling = null;
      });
    await polling;
  }
  const timer = setInterval(() => void poll(), 2000);
  await poll();
  return {
    poll,
    close: async () => {
      stopped = true;
      clearInterval(timer);
      await polling;
      await worker.close();
      await queue.close();
      await pool.end();
    },
  };
}
async function deliver(value: Delivery) {
  const mode =
    process.env.NOTIFICATION_DELIVERY_MODE ??
    (process.env.NODE_ENV === "production" ? "resend" : "capture");
  const token = unsubscribeToken(value.preference_id, value.token_version);
  const origin = process.env.STUDIO_ORIGIN ?? "http://127.0.0.1:3000";
  const api = process.env.API_PUBLIC_URL ?? "http://127.0.0.1:3001";
  const unsubscribe =
    origin + "/notifications/unsubscribe?token=" + encodeURIComponent(token);
  const oneClick =
    api +
    "/api/v1/public/notifications/unsubscribe?token=" +
    encodeURIComponent(token);
  const text =
    "A new quote is ready in your workspace.\nReceipt: " +
    value.receipt_code +
    "\nEstimated total: " +
    value.currency +
    " " +
    value.total +
    "\nOpen leads: " +
    origin +
    "/workspaces/leads?workspace=" +
    value.workspace_id +
    "\n\nUnsubscribe: " +
    unsubscribe;
  if (mode === "capture") {
    if (process.env.NODE_ENV === "production")
      throw Error("Capture delivery is development-only");
    if (
      !/^[0-9a-f-]{36}$/.test(value.id) ||
      !value.email ||
      /[\r\n]/.test(value.email)
    )
      throw Error("Invalid delivery");
    const root = resolve(
      process.env.NOTIFICATION_CAPTURE_ROOT ?? "../../tmp/notification-mailbox",
    );
    await mkdir(root, { recursive: true });
    const body =
      "To: " +
      value.email +
      "\r\nSubject: New BuildKit quote\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nList-Unsubscribe: <" +
      oneClick +
      ">\r\nList-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n\r\n" +
      text;
    try {
      await writeFile(join(root, value.id + ".eml"), body, {
        flag: "wx",
        mode: 0o600,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    return;
  }
  if (
    mode !== "resend" ||
    !process.env.RESEND_API_KEY ||
    !process.env.NOTIFICATION_FROM
  )
    throw Error("Configure notification delivery");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "lead-notification/" + value.id,
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM,
      to: [value.email],
      subject: "New BuildKit quote",
      text,
      headers: {
        "List-Unsubscribe": "<" + oneClick + ">",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  });
  await response.body?.cancel();
  if (!response.ok) throw Error("Notification provider rejected the delivery");
}
if (require.main === module) {
  void startNotificationWorker()
    .then((worker) => {
      const stop = async () => {
        await worker.close();
        process.exitCode = 0;
      };
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    })
    .catch(() => {
      console.error(
        "Notification worker could not start. Check restricted worker configuration.",
      );
      process.exitCode = 1;
    });
}
