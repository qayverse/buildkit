import { Resolver } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { BadRequestException } from "@nestjs/common";
const blocked = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["192.0.2.0", 24],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(network, bits, "ipv4");
export function localHooksAllowed() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_LOCAL_WEBHOOKS === "true"
  );
}
export function webhookUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestException("Enter a valid webhook URL");
  }
  if (url.username || url.password || url.hash)
    throw new BadRequestException(
      "Webhook URLs cannot include credentials or fragments",
    );
  const local =
    localHooksAllowed() &&
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:"))
    throw new BadRequestException("Use an HTTPS webhook URL");
  if (url.port && url.port !== "443" && !local)
    throw new BadRequestException("Public webhooks must use port 443");
  if (url.hostname.length > 253)
    throw new BadRequestException("Webhook hostname is too long");
  return { url, local };
}
function publicAddress(address: string) {
  if (isIP(address) === 4) return !blocked.check(address, "ipv4");
  if (isIP(address) === 6) {
    const publicV6 = new BlockList();
    publicV6.addSubnet("2000::", 3, "ipv6");
    const special = new BlockList();
    special.addSubnet("2001::", 23, "ipv6");
    special.addSubnet("2001:db8::", 32, "ipv6");
    special.addSubnet("2002::", 16, "ipv6");
    return publicV6.check(address, "ipv6") && !special.check(address, "ipv6");
  }
  return false;
}
export async function resolveWebhook(raw: string) {
  const { url, local } = webhookUrl(raw);
  if (local)
    return {
      url,
      address: url.hostname === "[::1]" ? "::1" : "127.0.0.1",
      family: url.hostname === "[::1]" ? 6 : 4,
    };
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const literal = isIP(hostname);
  if (literal) {
    if (!publicAddress(hostname))
      throw new BadRequestException(
        "Private and reserved webhook addresses are not allowed",
      );
    return { url, address: hostname, family: literal };
  }
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  try {
    const results = await Promise.allSettled([
      resolver.resolve4(hostname),
      resolver.resolve6(hostname),
    ]);
    const addresses = results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
    if (!addresses.length)
      throw new BadRequestException(
        "The webhook hostname could not be resolved",
      );
    if (addresses.some((address) => !publicAddress(address)))
      throw new BadRequestException(
        "Private and reserved webhook addresses are not allowed",
      );
    const address = addresses[0];
    if (!address)
      throw new BadRequestException("The webhook has no public address");
    return { url, address, family: isIP(address) };
  } finally {
    resolver.cancel();
  }
}
export async function postWebhook(
  raw: string,
  body: string,
  headers: Record<string, string>,
): Promise<number> {
  if (Buffer.byteLength(body) > 65536) throw Error("WEBHOOK_PAYLOAD_TOO_LARGE");
  const endpoint = await resolveWebhook(raw);
  return new Promise((resolve, reject) => {
    const transport =
      endpoint.url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = transport(
      endpoint.url,
      {
        method: "POST",
        family: endpoint.family,
        lookup: (_hostname, _options, callback) =>
          callback(null, endpoint.address, endpoint.family),
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(body)),
        },
      },
      (response) => {
        let length = 0;
        response.on("data", (chunk: Buffer) => {
          length += chunk.length;
          if (length > 4096) response.destroy();
        });
        response.once("end", () => resolve(response.statusCode ?? 0));
        response.once("close", () => resolve(response.statusCode ?? 0));
        response.once("error", reject);
      },
    );
    const timer = setTimeout(() => req.destroy(Error("WEBHOOK_TIMEOUT")), 5000);
    req.once("close", () => clearTimeout(timer));
    req.once("error", reject);
    req.end(body);
  });
}
