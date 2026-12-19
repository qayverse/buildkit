import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";
function key(purpose: string) {
  const master = process.env.NOTIFICATION_SIGNING_KEY;
  if (!master || master.length < 32)
    throw Error("Configure the shared server signing key");
  return createHmac("sha256", master)
    .update("buildkit/" + purpose)
    .digest();
}
export function encryptSecret(plain: string, purpose: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(purpose), iv),
    data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
export function decryptSecret(encoded: string, purpose: string) {
  const data = Buffer.from(encoded, "base64url");
  if (data.length < 29) throw Error("Invalid encrypted secret");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(purpose),
    data.subarray(0, 12),
  );
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([
    decipher.update(data.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}
