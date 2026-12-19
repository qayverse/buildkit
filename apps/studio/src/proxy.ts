import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  cookieOptions,
  isAuthCookie,
  settings,
  uncached,
} from "./app/auth/config";

// Page-entry guard. NestJS independently authorizes every data request and write.
export async function proxy(request: NextRequest) {
  const config = settings();
  let response = NextResponse.next({ request });
  const options = config
    ? cookieOptions(config)
    : {
        httpOnly: true,
        secure: request.nextUrl.protocol === "https:",
        sameSite: "lax" as const,
        path: "/",
      };

  function finish(result: NextResponse) {
    for (const cookie of response.cookies.getAll()) result.cookies.set(cookie);
    result.headers.set("Cache-Control", "private, no-store");
    result.headers.set("Pragma", "no-cache");
    result.headers.set("Expires", "0");
    return result;
  }
  function login() {
    for (const cookie of request.cookies.getAll()) {
      if (isAuthCookie(cookie.name))
        response.cookies.set(cookie.name, "", { ...options, maxAge: 0 });
    }
    return finish(
      NextResponse.redirect(new URL("/sign-in", config?.studio ?? request.url)),
    );
  }
  function unavailable(status: 429 | 503 = 503, retryAfter = "5") {
    return finish(
      NextResponse.json(
        {
          message:
            status === 429
              ? "Too many verification requests. Wait before reloading."
              : "Account verification unavailable. Reload to try again.",
        },
        { status, headers: { "Retry-After": retryAfter } },
      ),
    );
  }

  if (
    !config ||
    !request.cookies.getAll().some((cookie) => isAuthCookie(cookie.name))
  )
    return login();
  try {
    const { auth } = createServerClient(config.url, config.key, {
      global: { fetch: uncached },
      cookieOptions: { name: AUTH_COOKIE_NAME, ...options },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(entries) {
          const previous = response.cookies.getAll();
          for (const entry of entries)
            request.cookies.set(entry.name, entry.value);
          response = NextResponse.next({ request });
          for (const cookie of previous) response.cookies.set(cookie);
          for (const entry of entries)
            response.cookies.set(entry.name, entry.value, {
              ...entry.options,
              ...options,
            });
        },
      },
    });
    // getUser revalidates identity with Supabase; cookie presence/getSession alone is not authentication.
    const identity = await auth.getUser();
    if (identity.error) {
      if (identity.error.status === 429) return unavailable(429);
      return !identity.error.status || identity.error.status >= 500
        ? unavailable()
        : login();
    }
    if (!identity.data.user) return login();
    // Read the token only for transport after identity has been verified.
    const { data, error } = await auth.getSession();
    if (error?.status === 429) return unavailable(429);
    if (error)
      return !error.status || error.status >= 500 ? unavailable() : login();
    if (!data.session) return login();
    const access = await uncached(`${config.api}/api/v1/auth/session`, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
      signal: request.signal,
    });
    if (!access.ok) {
      await access.body?.cancel();
      if (access.status === 429)
        return unavailable(429, access.headers.get("Retry-After") ?? "5");
      return access.status === 401 || access.status === 403
        ? login()
        : unavailable();
    }
    const account = await access.json();
    if (!account?.user || account.user.id !== identity.data.user.id)
      return login();
    return finish(response);
  } catch {
    return unavailable();
  }
}

export const config = {
  matcher: ["/", "/create/:path*", "/onboarding/:path*"],
};
