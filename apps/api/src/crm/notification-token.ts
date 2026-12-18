import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
const Payload = z
  .object({
    id: z.uuid(),
    version: z.number().int().positive(),
    channel: z.enum(["lead", "weekly_digest"]).default("lead"),
    expires: z.number().int().positive(),
  })
  .strict();
function secret() {
  const value = process.env.NOTIFICATION_SIGNING_KEY;
  if (!value || value.length < 32)
    throw Error("Notification signing key is not configured");
  return value;
}
export function unsubscribeToken(
  id: string,
  version: number,
  channel: "lead" | "weekly_digest" = "lead",
) {
  const payload = Buffer.from(
    JSON.stringify({
      id,
      version,
      channel,
      expires: Math.floor(Date.now() / 1000) + 90 * 86400,
    }),
  ).toString("base64url");
  return (
    payload +
    "." +
    createHmac("sha256", secret()).update(payload).digest("base64url")
  );
}
export function readUnsubscribeToken(raw: string) {
  if (raw.length > 512) throw Error("Invalid token");
  const [payload, signature, extra] = raw.split(".");
  if (!payload || !signature || extra) throw Error("Invalid token");
  const expected = createHmac("sha256", secret()).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw Error("Invalid token");
  const result = Payload.parse(
    JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
  );
  if (
    result.expires < Date.now() / 1000 ||
    result.expires > Date.now() / 1000 + 91 * 86400
  )
    throw Error("Expired token");
  return result;
}
