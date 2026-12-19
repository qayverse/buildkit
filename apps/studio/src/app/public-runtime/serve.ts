import { headers as requestHeaders } from "next/headers";
import { createHmac, randomBytes } from "node:crypto";
import { readProjection } from "./projection";
import { renderWidget, unavailable } from "./render";
export async function serveWidget(slug: string, preview = false) {
  const nonce = randomBytes(18).toString("base64");
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  let status = 503,
    html = unavailable(503);
  try {
    if (
      !(
        preview ? /^[A-Za-z0-9_-]{32,256}$/ : /^[a-z0-9][a-z0-9-]{0,119}$/
      ).test(slug)
    ) {
      status = 404;
      throw Error();
    }
    const raw = process.env.BUILDKIT_API_URL ?? "";
    const api = new URL(raw);
    if (
      raw !== api.origin ||
      !(
        api.protocol === "https:" ||
        (api.protocol === "http:" &&
          ["127.0.0.1", "localhost"].includes(api.hostname))
      )
    )
      throw Error();
    const response = await fetch(
      api.origin +
        "/api/v1/public/" +
        (preview ? "previews/" : "widgets/") +
        encodeURIComponent(slug),
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    status = response.status === 404 ? 404 : 503;
    if (!response.ok) throw Error();
    const body = await response.text();
    if (body.length > 524288) throw Error();
    const data = readProjection(JSON.parse(body), preview);
    if (!preview && data.slug !== slug) throw Error();
    const frame =
      response.headers.get("content-security-policy") ??
      "frame-ancestors 'none'";
    const ancestors =
      /^frame-ancestors (?:(?:'self'|'none'|https?:\/\/[^\s;]+)\s*)+$/.test(
        frame,
      )
        ? frame
        : "frame-ancestors 'none'";
    headers.set(
      "Content-Security-Policy",
      `default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; img-src 'self' https:; connect-src ${api.origin}; form-action 'none'; ${ancestors}`,
    );
    let geo: string | undefined;
    const key = process.env.WIDGET_GEO_SIGNING_KEY;
    if (!preview && process.env.VERCEL === "1" && key && key.length >= 32) {
      const country = (await requestHeaders()).get("x-vercel-ip-country");
      if (
        country &&
        /^[A-Z]{2}$/.test(country) &&
        country !== "XX" &&
        country !== "ZZ"
      ) {
        const expiry = Math.floor(Date.now() / 1000) + 3600;
        const signature = createHmac("sha256", key)
          .update([slug, country, expiry].join("."))
          .digest("hex");
        geo = [country, expiry, signature].join(".");
      }
    }
    html = renderWidget(
      data,
      api.origin,
      nonce,
      preview ? slug : undefined,
      geo,
    );
    status = 200;
  } catch {
    html = unavailable(status);
    headers.set(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    );
    if (status === 503) headers.set("Retry-After", "5");
  }
  if (preview) headers.set("Referrer-Policy", "no-referrer");
  return new Response(html, { status, headers });
}
