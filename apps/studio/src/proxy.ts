import { NextResponse, type NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";
import { provider, settings } from "./app/auth/server";
import { verifySession } from "./app/auth/session";
import { returnDestination } from "./app/auth/paths";
export async function proxy(request: NextRequest) {
  const config = settings();
  const signIn = request.nextUrl.pathname === "/sign-in";
  const changes = new Map<string, { value: string; options: CookieOptions }>();
  function finish(response: NextResponse) {
    for (const [name, { value, options }] of changes)
      response.cookies.set(name, value, options);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  function unavailable() {
    return finish(
      new NextResponse(
        '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Account service unavailable</title></head><body><main><h1>Account service unavailable</h1><p>We could not verify your session. Please try again shortly.</p><a href="">Try again</a></main></body></html>',
        {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy":
              "default-src \'none\'; frame-ancestors \'none\'; base-uri \'none\'",
            "Retry-After": "5",
          },
        },
      ),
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
  if (!config) return signIn ? finish(NextResponse.next()) : unavailable();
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
    if (result.kind === "unavailable") return unavailable();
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
    "/",
    "/sign-in",
    "/account",
    "/workspaces/:path*",
    "/onboarding/:path*",
    "/publishing/:path*",
    "/billing/:path*",
    "/admin/:path*",
    "/join/:path*",
    "/analytics",
    "/builder",
    "/create",
    "/leads",
    "/library",
    "/resources",
    "/rules",
    "/settings",
    "/tools/:path*",
  ],
};
