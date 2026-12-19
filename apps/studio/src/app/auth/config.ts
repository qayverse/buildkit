function origin(value?: string) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (value !== url.origin) return;
  if (
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    return value;
}

export function settings() {
  const studio = origin(process.env.STUDIO_ORIGIN),
    api = origin(process.env.BUILDKIT_API_URL),
    url = origin(process.env.SUPABASE_URL),
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (studio && api && url && key?.startsWith("sb_publishable_"))
    return { studio, api, url, key };
}

// The two loopback names are equivalent local entry points, on the configured port only.
// Hosted Studio origins still require an exact match.
export function isStudioOrigin(value: string | null, studio: string) {
  if (value === studio) return true;
  if (!value || !origin(value)) return false;
  const expected = new URL(studio);
  const actual = new URL(value);
  const loopback = ["localhost", "127.0.0.1"];
  return (
    expected.protocol === "http:" &&
    actual.protocol === "http:" &&
    loopback.includes(expected.hostname) &&
    loopback.includes(actual.hostname) &&
    expected.port === actual.port
  );
}

export const uncached: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: init?.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });

export const AUTH_COOKIE_NAME = "bk-auth";
export function isAuthCookie(name: string) {
  return (
    name === AUTH_COOKIE_NAME ||
    name.startsWith(AUTH_COOKIE_NAME + ".") ||
    name.startsWith(AUTH_COOKIE_NAME + "-")
  );
}
export function cookieOptions(
  config: NonNullable<ReturnType<typeof settings>>,
) {
  return {
    httpOnly: true,
    secure: config.studio.startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
  };
}
