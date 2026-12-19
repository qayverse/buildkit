import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { CookieOptions } from "@supabase/ssr";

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
// The two loopback names are equivalent local entry points, on the configured port only.
// Hosted Studio origins still require an exact match.
export function isStudioOrigin(value: string | null, studio: string) {
  if (!origin(studio) || !value || !origin(value)) return false;
  if (value === studio) return true;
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

export function settings() {
  const studio = origin(process.env.STUDIO_ORIGIN),
    api = origin(process.env.BUILDKIT_API_URL),
    url = origin(process.env.SUPABASE_URL),
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (studio && api && url && key?.startsWith("sb_publishable_"))
    return { studio, api, url, key };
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
type CookieStore = {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options: CookieOptions): void;
};
export async function provider(
  config: NonNullable<ReturnType<typeof settings>>,
  store?: CookieStore,
) {
  const jar = store ?? (await cookies());
  const options = {
    httpOnly: true,
    secure: config.studio.startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
  };
  const name = "bk-auth";
  const { auth } = createServerClient(config.url, config.key, {
    global: { fetch: uncached },
    cookieOptions: { name, ...options },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(entries) {
        for (const entry of entries)
          jar.set(entry.name, entry.value, { ...entry.options, ...options });
      },
    },
  });
  function clear() {
    for (const c of jar.getAll())
      if (
        c.name === name ||
        c.name.startsWith(name + ".") ||
        c.name.startsWith(name + "-")
      )
        jar.set(c.name, "", { ...options, maxAge: 0 });
  }
  return { auth, clear };
}
