import { settings, provider, uncached } from "../../auth/server";

function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function resolveAccessToken() {
  const config = settings();
  if (!config) return { error: reply({ message: "Workspace service unavailable." }, 503) };
  try {
    const { auth, clear } = await provider(config);
    const { data, error } = await auth.getSession();
    if (error && (!error.status || error.status >= 500 || error.status === 429)) {
      return { error: reply({ message: "Account service unavailable." }, 503) };
    }
    if (!data.session) {
      clear();
      return { error: reply({ message: "Session expired. Please sign in again." }, 401) };
    }
    return { config, token: data.session.access_token, clear };
  } catch {
    return { error: reply({ message: "Account service unavailable." }, 503) };
  }
}

export async function GET(request: Request) {
  const session = await resolveAccessToken();
  if ("error" in session) return session.error;

  const { searchParams } = new URL(request.url);
  const query = new URLSearchParams();
  const limit = searchParams.get("limit");
  const cursor = searchParams.get("cursor");
  if (limit) query.set("limit", limit);
  if (cursor) query.set("cursor", cursor);

  const suffix = query.toString() ? `?${query.toString()}` : "";
  try {
    const res = await uncached(`${session.config.api}/api/v1/workspaces${suffix}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (res.status === 401 || res.status === 403) {
      session.clear();
      return reply({ message: "Session expired. Please sign in again." }, res.status);
    }
    const body = await res.json().catch(() => ({ message: "Unexpected API response." }));
    return reply(body, res.status);
  } catch {
    return reply({ message: "Workspace service unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  const session = await resolveAccessToken();
  if ("error" in session) return session.error;

  if (request.headers.get("origin") !== session.config.studio) {
    return reply({ message: "Invalid origin." }, 403);
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return reply({ message: "Expected JSON." }, 415);
  }
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return reply({ message: "Invalid request payload." }, 400);
  }

  try {
    const res = await uncached(`${session.config.api}/api/v1/workspaces`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 || res.status === 403) {
      session.clear();
      return reply({ message: "Session expired. Please sign in again." }, res.status);
    }
    const body = await res.json().catch(() => ({ message: "Unexpected API response." }));
    return reply(body, res.status);
  } catch {
    return reply({ message: "Workspace service unavailable." }, 503);
  }
}
