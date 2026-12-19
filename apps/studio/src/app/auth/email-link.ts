import { cookies } from "next/headers";
import { provider, settings, isStudioOrigin } from "./server";
import { recoveryAccess } from "./recovery";
import { signupDestination } from "./paths";
export async function completeEmailLink(
  request: Request,
  purpose: "auth" | "recovery",
) {
  const config = settings();
  if (!config)
    return new Response("Account access unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const studio = host ? url.protocol + "//" + host : url.origin;
  if (!isStudioOrigin(studio, config.studio))
    return new Response("Invalid Studio origin", { status: 403 });
  let destination = "/sign-in?step=link-invalid";
  const code = url.searchParams.get("code");
  if (code && code.length <= 2048 && !url.searchParams.has("error")) {
    const client = await provider(config, undefined, purpose);
    try {
      const flowId = url.searchParams.get("sb_flow_id");
      const exchanged = await client.auth.exchangeCodeForSession(
        code,
        flowId ? { flowId } : undefined,
      );
      if (!exchanged.error && exchanged.data.session) {
        const token = exchanged.data.session.access_token;
        const claims = await client.auth.getClaims(token);
        const identity = await client.auth.getUser(token);
        const methods: unknown = claims.data?.claims.amr;
        const isRecovery =
          Array.isArray(methods) &&
          methods.some(
            (method: unknown) =>
              method &&
              typeof method === "object" &&
              "method" in method &&
              method.method === "recovery",
          );
        if (
          !claims.error &&
          !identity.error &&
          identity.data.user.email_confirmed_at
        ) {
          if (isRecovery) {
            if (purpose === "auth") {
              const isolated = await provider(config, undefined, "recovery");
              const transferred = await isolated.auth.setSession({
                access_token: token,
                refresh_token: exchanged.data.session.refresh_token,
              });
              client.clear();
              if (transferred.error) {
                isolated.clear();
                throw transferred.error;
              }
            }
            const recovery = await recoveryAccess(config);
            if (recovery.kind === "ready" || recovery.kind === "unavailable")
              destination = "/reset-password";
            else {
              recovery.clear();
              destination =
                recovery.kind === "unconfirmed"
                  ? "/sign-in?step=verify-first"
                  : "/sign-in?step=link-invalid";
            }
          } else if (purpose === "auth")
            destination = signupDestination(url.searchParams.get("returnTo"));
          else client.clear();
        } else client.clear();
      }
    } catch {
      /* Do not expose provider links, codes, sessions or internal errors. */
    }
  }
  const jar = await cookies();
  jar.set("bk-email-flow", "", {
    httpOnly: true,
    secure: config.studio.startsWith("https:"),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return new Response(null, {
    status: 303,
    headers: {
      Location: studio + destination + "#",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
