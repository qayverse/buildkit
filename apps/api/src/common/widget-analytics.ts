import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const AnalyticsContext = z
  .object({
    source: z.enum(["direct", "link", "embed", "qr"]),
    device: z.enum(["desktop", "mobile", "tablet", "unknown"]),
    geo: z.string().max(100).optional(),
  })
  .strict();

export function eventDimensions(
  slug: string,
  context?: z.infer<typeof AnalyticsContext>,
) {
  const { source = "direct", device = "unknown", geo } = context ?? {};
  return { source, device, country: verifiedCountry(slug, geo) };
}

function verifiedCountry(slug: string, proof?: string) {
  const key = process.env.WIDGET_GEO_SIGNING_KEY;
  const parts = proof?.match(/^([A-Z]{2})\.(\d{10})\.([a-f0-9]{64})$/);
  if (!key || key.length < 32 || !parts) return "unknown";
  const [, country, expiry, signature] = parts;
  if (!country || !expiry || !signature) return "unknown";
  const now = Math.floor(Date.now() / 1000);
  if (Number(expiry) < now || Number(expiry) > now + 3660) return "unknown";
  const expected = createHmac("sha256", key)
    .update([slug, country, expiry].join("."))
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"))
    ? country
    : "unknown";
}
