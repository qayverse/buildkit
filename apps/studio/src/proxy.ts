import { NextResponse, type NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";
import { provider, isStudioOrigin } from "./app/auth/server";
import { analyzeConfiguration } from "./app/auth/configuration";
import {
  unavailableDocument,
  type AvailabilityCode,
} from "./app/auth/unavailable";
import { verifySession } from "./app/auth/session";
import { returnDestination } from "./app/auth/paths";
export async function proxy(request: NextRequest) {
  const configuration = analyzeConfiguration(process.env);
  const config = configuration.config;
  const signIn = request.nextUrl.pathname === "/sign-in";
  // if (
  //   config &&
  //   request.nextUrl.pathname === "/" &&
  //   (request.nextUrl.searchParams.has("code") ||
  //     request.nextUrl.searchParams.has("error"))
  // ) {
  //   const host = request.headers.get("host");
  //   const studio = host
  //     ? request.nextUrl.protocol + "//" + host
  //     : config.studio;
  //   if (!isStudioOrigin(studio, config.studio))
  //     return new NextResponse("Invalid Studio origin", {
  //       status: 403,
  //       headers: { "Cache-Control": "no-store" },
  //     });
  //   const target = new URL(
  //     request.nextUrl.searchParams.has("error")
  //       ? "/sign-in?step=link-invalid"
  //       : request.cookies.get("bk-email-flow")?.value === "recovery"
  //         ? "/auth/recovery/callback"
  //         : "/auth/callback",
  //     studio,
  //   );
  //   if (!request.nextUrl.searchParams.has("error"))
  //     for (const key of ["code", "sb_flow_id"]) {
  //       const value = request.nextUrl.searchParams.get(key);
  //       if (value) target.searchParams.set(key, value);
  //     }
  //   return NextResponse.redirect(target.href + "#", {
  //     status: 303,
  //     headers: {
  //       "Cache-Control": "private, no-store",
  //       "Referrer-Policy": "no-referrer",
  //     },
  //   });
  // }
  const changes = new Map<string, { value: string; options: CookieOptions }>();
  function finish(response: NextResponse) {
    for (const [name, { value, options }] of changes)
      response.cookies.set(name, value, options);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  function unavailable(
    code: AvailabilityCode = "BK-AUTH-002",
    reason = "session_verification_unavailable",
  ) {
    console.error(
      "studio.auth.unavailable",
      JSON.stringify({
        code,
        reason,
        ...(code === "BK-AUTH-001" ? { issues: configuration.issues } : {}),
      }),
    );
    return finish(
      new NextResponse(unavailableDocument(code), {
        status: 503,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          "Referrer-Policy": "no-referrer",
          "Retry-After": "5",
          "X-Buildkit-Error": code,
        },
      }),
    );
  }
  function login(expired = false) {
    const url = new URL("/sign-in", config?.studio ?? request.url);
    const destination = signIn
      ? request.nextUrl.searchParams.get("returnTo")
      : request.nextUrl.pathname + request.nextUrl.search;
    const target = returnDestination(destination);
    if (target !== "/workspaces") url.searchParams.set("returnTo", target);
    if (expired) url.searchParams.set("step", "expired");
    return finish(NextResponse.redirect(url, 303));
  }
  if (!config)
    return signIn
      ? finish(NextResponse.next())
      : unavailable("BK-AUTH-001", "invalid_configuration");
  const hasSession = request.cookies
    .getAll()
    .some(({ name }) => name === "bk-auth" || /^bk-auth\.\d+$/.test(name));
  if (!hasSession) return signIn ? finish(NextResponse.next()) : login();
  try {
    const { auth, clear } = await provider(config, {
      getAll: () => request.cookies.getAll(),
      set(name, value, options) {
        request.cookies.set(name, value);
        changes.set(name, { value, options });
      },
    });
    const result = await verifySession(config, auth);
    if (result.kind === "unavailable")
      return unavailable("BK-AUTH-002", result.reason);
    if (result.kind === "expired") {
      clear();
      return login(true);
    }
    if (signIn)
      return finish(
        NextResponse.redirect(
          new URL(
            returnDestination(request.nextUrl.searchParams.get("returnTo")),
            config.studio,
          ),
          303,
        ),
      );
    return finish(NextResponse.next({ request }));
  } catch {
    return unavailable();
  }
}
export const config = {
  matcher: [
    // "/overview",
    // "/viewplans",
    // "/billings",
    // "/",
    // "/sign-in",
    // "/account",
    // "/workspaces/:path*",
    // "/onboarding/:path*",
    // "/publishing/:path*",
    // "/billing/:path*",
    // "/admin/:path*",
    // "/join/:path*",
    // "/analytics",
    // "/builder",
    // "/create",
    // "/leads",
    // "/library",
    // "/resources",
    // "/rules",
    // "/settings",
    // "/tools/:path*",
  ],
};
