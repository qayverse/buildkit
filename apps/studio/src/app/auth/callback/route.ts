import { provider, settings } from "../server";
import { isStudioOrigin } from "../config";
export async function GET(request: Request) {
  const config = settings();
  if (!config)
    return new Response("Account access unavailable", { status: 503 });
  // Next normalizes loopback URLs to localhost internally. Preserve the browser's
  // validated Host so a callback to 127.0.0.1 keeps the host-bound PKCE cookie.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const studio = host ? `${url.protocol}//${host}` : url.origin;
  if (!isStudioOrigin(studio, config.studio))
    return new Response("Invalid Studio origin", { status: 403 });
  const code = new URL(request.url).searchParams.get("code");
  let destination = "/sign-in?step=failed";
  if (code && code.length <= 2048) {
    try {
      const { auth } = await provider(config);
      const { data, error } = await auth.exchangeCodeForSession(code);
      if (!error && data.session) destination = "/sign-in?step=account";
    } catch {
      /* Never include a provider code in the response. */
    }
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: studio + destination,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
