import { provider, settings } from "../server";
export async function GET(request: Request) {
  const config = settings();
  if (!config)
    return new Response("Account access unavailable", { status: 503 });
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
      Location: config.studio + destination,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
