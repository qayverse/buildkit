import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  settings,
  uncached,
  AUTH_COOKIE_NAME,
  isAuthCookie,
  cookieOptions,
} from "./config";
export { settings, uncached } from "./config";
export async function provider(
  config: NonNullable<ReturnType<typeof settings>>,
) {
  const jar = await cookies();
  const options = cookieOptions(config);
  const name = AUTH_COOKIE_NAME;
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
      if (isAuthCookie(c.name)) jar.set(c.name, "", { ...options, maxAge: 0 });
  }
  return { auth, clear };
}
