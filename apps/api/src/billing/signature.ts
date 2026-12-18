import { createHmac, timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
export function billingKey() {
  const key = process.env.BILLING_WEBHOOK_SECRET;
  if (!key || key.length < 32)
    throw new ServiceUnavailableException(
      "Billing signing key is not configured",
    );
  return key;
}
export function signBilling(
  body: Buffer,
  timestamp = Math.floor(Date.now() / 1000),
) {
  return (
    "t=" +
    timestamp +
    ",v1=" +
    createHmac("sha256", billingKey())
      .update(String(timestamp) + ".")
      .update(body)
      .digest("hex")
  );
}
export function verifyBilling(body: Buffer, header: string) {
  if (body.length > 65536 || header.length > 256)
    throw new BadRequestException("Invalid billing event");
  const match = /^t=(\d{10}),v1=([a-f0-9]{64})$/.exec(header);
  if (!match) throw new BadRequestException("Invalid billing signature");
  const timestamp = Number(match[1]);
  if (Math.abs(Date.now() / 1000 - timestamp) > 300)
    throw new BadRequestException("Billing signature expired");
  const signature = Buffer.from(match[2] ?? "", "hex"),
    expected = createHmac("sha256", billingKey())
      .update(String(timestamp) + ".")
      .update(body)
      .digest();
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(signature, expected)
  )
    throw new BadRequestException("Invalid billing signature");
}
export function localBilling() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.BILLING_PROVIDER === "local"
  );
}
export function requireLocalBilling() {
  if (!localBilling())
    throw new ServiceUnavailableException(
      "Choose and configure an approved hosted payment provider before enabling checkout",
    );
}
