import { settings, provider } from "../../auth/server";

export function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function resolveAccessToken() {
  const config = settings();
  if (!config)
    return { error: reply({ message: "Workspace service unavailable." }, 503) };
  try {
    const { auth, clear } = await provider(config);
    const { data, error } = await auth.getSession();
    if (
      error &&
      (!error.status || error.status >= 500 || error.status === 429)
    ) {
      return { error: reply({ message: "Account service unavailable." }, 503) };
    }
    if (!data.session) {
      clear();
      return {
        error: reply(
          { message: "Session expired. Please sign in again." },
          401,
        ),
      };
    }
    return { config, token: data.session.access_token, clear };
  } catch {
    return { error: reply({ message: "Account service unavailable." }, 503) };
  }
}
