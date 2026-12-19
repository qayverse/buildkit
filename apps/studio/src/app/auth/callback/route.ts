import { provider, settings, isStudioOrigin } from "../server";
export async function GET(request: Request) {
  const config = settings();
  if (!config)
    return new Response("Account access unavailable", { status: 503 });
  // Preserve the validated loopback Host for host-bound PKCE cookies.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const studio = host ? `${url.protocol}//${host}` : url.origin;
  if (!isStudioOrigin(studio, config.studio))
    return new Response("Invalid Studio origin", { status: 403 });
  const code = url.searchParams.get("code");
  let destination = "/sign-in?step=failed";
  if (code && code.length <= 2048) {
    try {
      const { auth } = await provider(config);
      const { data, error } = await auth.exchangeCodeForSession(code);
      if (!error && data.session) destination = "/workspaces";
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
