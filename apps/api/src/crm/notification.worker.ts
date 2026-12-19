import { supabaseHeaders } from "../infrastructure/supabase-headers";
import { PrivateUploadStore } from "../authoring/private-upload.store";
import { z } from "zod";
import { createHmac, randomUUID, createHash } from "node:crypto";
import { decryptSecret } from "../business/secrets";
import { isSlack, deliveryUrl, slackPayload } from "../business/slack";
import { postWebhook } from "../business/webhook-transport";
import { Pool } from "pg";
import { Queue, Worker } from "bullmq";
import { mkdir, writeFile, rename, rm } from "node:fs/promises";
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
    options: "-c timezone=UTC",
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
      const {
        id,
        lease,
        kind = "lead",
      } = z
        .object({
          id: z.uuid(),
          lease: z.uuid(),
          kind: z
            .enum(["lead", "digest", "invitation", "webhook", "deletion"])
            .optional(),
        })
        .parse(job.data);
      if (kind === "deletion") {
        try {
          const result = await pool.query<{ payload: unknown }>(
            "SELECT buildkit_delivery.deletion_payload($1::uuid,$2::uuid) AS payload",
            [id, lease],
          );
          const data = z
            .object({
              scope: z.enum(["workspace", "account"]),
              user_id: z.uuid(),
              workspace_id: z.uuid().nullable(),
              files: z.array(z.string()).max(10000),
            })
            .parse(result.rows[0]?.payload);
          const store = new PrivateUploadStore();
          for (const key of data.files) {
            if (
              !data.workspace_id ||
              !key.startsWith("workspaces/" + data.workspace_id + "/")
            )
              throw Error("INVALID_CLEANUP_MANIFEST");
            await store.remove(key);
          }
          if (data.scope === "account") {
            if (process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) {
              const base = new URL(process.env.SUPABASE_URL);
              if (base.protocol !== "https:")
                throw Error("AUTH_PROVIDER_REQUIRES_HTTPS");
              const response = await fetch(
                base.origin + "/auth/v1/admin/users/" + data.user_id,
                {
                  method: "DELETE",
                  headers: {
                    ...supabaseHeaders(process.env.SUPABASE_SECRET_KEY),
                  },
                  signal: AbortSignal.timeout(10000),
                  redirect: "error",
                },
              );
              await response.body?.cancel();
              if (!response.ok && response.status !== 404)
                throw Error("AUTH_PROVIDER_DELETE_FAILED");
            } else if (process.env.NODE_ENV === "production")
              throw Error("CONFIGURE_AUTH_PROVIDER_DELETION");
          }
          await pool.query(
            "SELECT buildkit_delivery.finish_deletion($1::uuid,$2::uuid,true)",
            [id, lease],
          );
          return { deleted: true };
        } catch {
          await pool.query(
            "SELECT buildkit_delivery.finish_deletion($1::uuid,$2::uuid,false)",
            [id, lease],
          );
          throw Error("DELETION_FAILED");
        }
      }
      if (kind !== "lead") {
        let status: number | null = null;
        const finish =
          kind === "digest"
            ? "SELECT buildkit_delivery.finish($1::uuid,$2::uuid,$3::boolean)"
            : kind === "invitation"
              ? "SELECT buildkit_delivery.finish_invitation($1::uuid,$2::uuid,$3::boolean,$4::integer)"
              : "SELECT buildkit_delivery.finish_webhook($1::uuid,$2::uuid,$3::boolean,$4::integer)";
        try {
          const sql =
            kind === "digest"
              ? "SELECT buildkit_delivery.digest_payload($1::uuid,$2::uuid) AS payload"
              : kind === "invitation"
                ? "SELECT buildkit_delivery.invitation_payload($1::uuid,$2::uuid) AS payload"
                : "SELECT buildkit_delivery.webhook_payload($1::uuid,$2::uuid) AS payload";
          const result = await pool.query<{ payload: unknown }>(sql, [
            id,
            lease,
          ]);
          const raw = result.rows[0]?.payload;
          if (!raw) throw Error("DELIVERY_NO_LONGER_AUTHORIZED");
          if (kind === "webhook") {
            const data = z
              .object({
                id: z.uuid(),
                url: z.string(),
                secret_encrypted: z.string(),
                payload: z.record(z.string(), z.unknown()),
              })
              .parse(raw);
            const timestamp = String(Math.floor(Date.now() / 1000));
            const url = deliveryUrl(data.url);
            const body = JSON.stringify(
              isSlack(url) ? slackPayload(data.payload.type) : data.payload,
            );
            const signature = createHmac(
              "sha256",
              decryptSecret(data.secret_encrypted, "webhook-secret"),
            )
              .update(timestamp + "." + body)
              .digest("hex");
            status = await postWebhook(url, body, {
              "X-BuildKit-Delivery": id,
              "X-BuildKit-Timestamp": timestamp,
              "X-BuildKit-Signature": "v1=" + signature,
            });
            if (status < 200 || status >= 300) throw Error("WEBHOOK_REJECTED");
          } else if (kind === "invitation") {
            const data = z
              .object({
                id: z.uuid(),
                email: z.email(),
                name: z.string(),
                role: z.string(),
                token_encrypted: z.string(),
              })
              .parse(raw);
            await sendMail({
              id,
              email: data.email,
              subject: "You are invited to " + data.name,
              idempotencyKey:
                "invitation/" +
                id +
                "/" +
                createHash("sha256").update(data.token_encrypted).digest("hex"),
              text:
                "You have been invited to " +
                data.name +
                " as " +
                data.role +
                ".\nAccept your invitation: " +
                (process.env.STUDIO_ORIGIN ?? "http://127.0.0.1:3000") +
                "/join?token=" +
                decryptSecret(data.token_encrypted, "team-invitation") +
                "\nThis invitation expires in seven days. Sign in using the invited email address.",
            });
          } else {
            const data = z
              .object({
                id: z.uuid(),
                email: z.email(),
                name: z.string(),
                workspace_id: z.uuid(),
                preference_id: z.uuid(),
                token_version: z.number().int(),
                period_start: z.string(),
                period_end: z.string(),
                visitors: z.number().int().nonnegative(),
                calculations: z.number().int().nonnegative(),
                inquiries: z.number().int().nonnegative(),
              })
              .parse(raw);
            const token = unsubscribeToken(
              data.preference_id,
              data.token_version,
              "weekly_digest",
            );
            const origin = process.env.STUDIO_ORIGIN ?? "http://127.0.0.1:3000";
            const oneClick =
              (process.env.API_PUBLIC_URL ?? "http://127.0.0.1:3001") +
              "/api/v1/public/notifications/unsubscribe?token=" +
              encodeURIComponent(token);
            await sendMail({
              id,
              email: data.email,
              subject: "Your weekly BuildKit activity",
              oneClick,
              text:
                data.name +
                " — Weekly activity\n" +
                data.period_start +
                " to " +
                data.period_end +
                "\nVisitors: " +
                data.visitors +
                "\nCalculations: " +
                data.calculations +
                "\nInquiries: " +
                data.inquiries +
                "\nOpen dashboard: " +
                origin +
                "/workspaces?workspace=" +
                data.workspace_id +
                "\nUnsubscribe: " +
                origin +
                "/notifications/unsubscribe?token=" +
                encodeURIComponent(token),
            });
          }
          await pool.query(
            finish,
            kind === "digest" ? [id, lease, true] : [id, lease, true, status],
          );
          return { delivered: true };
        } catch {
          await pool.query(
            finish,
            kind === "digest" ? [id, lease, false] : [id, lease, false, status],
          );
          throw Error("DELIVERY_FAILED");
        }
      }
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
      await pool.query("SELECT buildkit_delivery.schedule_digests()");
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
      for (const kind of [
        "digest",
        "invitation",
        "webhook",
        "deletion",
      ] as const) {
        const statement =
          kind === "deletion"
            ? "SELECT * FROM buildkit_delivery.claim_deletion($1)"
            : kind === "digest"
              ? "SELECT * FROM buildkit_delivery.claim_digest($1)"
              : kind === "invitation"
                ? "SELECT * FROM buildkit_delivery.claim_invitation($1)"
                : "SELECT * FROM buildkit_delivery.claim_webhook($1)";
        const extra = await pool.query<Lease>(statement, [
          Math.min(capacity, 5),
        ]);
        for (const lease of extra.rows)
          await queue.add(
            kind,
            { id: lease.id, lease: lease.lease_token, kind },
            { jobId: kind + "_" + lease.id + "_" + lease.lease_token },
          );
      }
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
  return sendMail({
    id: value.id,
    email: value.email,
    subject: "New BuildKit quote",
    idempotencyKey: "lead-notification/" + value.id,
    text,
    oneClick,
  });
}
export async function sendMail(value: {
  id: string;
  email: string;
  subject: string;
  text: string;
  oneClick?: string;
  idempotencyKey?: string;
}) {
  const mode =
    process.env.NOTIFICATION_DELIVERY_MODE ??
    (process.env.NODE_ENV === "production" ? "resend" : "capture");
  const headers: Record<string, string> = value.oneClick
    ? {
        "List-Unsubscribe": "<" + value.oneClick + ">",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      }
    : {};
  if (
    !z.uuid().safeParse(value.id).success ||
    !z.email().safeParse(value.email).success ||
    /[\r\n]/.test(value.email)
  )
    throw Error("INVALID_DELIVERY");
  if (mode === "capture") {
    if (process.env.NODE_ENV === "production")
      throw Error("Capture delivery is development-only");
    const root = resolve(
      process.env.NOTIFICATION_CAPTURE_ROOT ?? "../../tmp/notification-mailbox",
    );
    await mkdir(root, { recursive: true });
    const body =
      "To: " +
      value.email +
      "\r\nSubject: " +
      value.subject.replace(/[\r\n]/g, " ") +
      "\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n" +
      Object.entries(headers)
        .map(([k, v]) => k + ": " + v + "\r\n")
        .join("") +
      "\r\n" +
      value.text;
    const temporary = join(root, value.id + "." + randomUUID() + ".tmp");
    try {
      await writeFile(temporary, body, { flag: "wx", mode: 0o600 });
      await rename(temporary, join(root, value.id + ".eml"));
    } finally {
      await rm(temporary, { force: true });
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
      "Idempotency-Key":
        value.idempotencyKey ?? "buildkit-notification/" + value.id,
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM,
      to: [value.email],
      subject: value.subject,
      text: value.text,
      headers,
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
