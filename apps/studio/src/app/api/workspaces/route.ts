import { isStudioOrigin } from "../../auth/server";
import { uncached } from "../../auth/server";
import { reply, resolveAccessToken } from "./session";
import { readWorkspaceBody, withUpstreamHeaders } from "./transport";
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
    const res = await uncached(
      `${session.config.api}/api/v1/workspaces${suffix}`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
      },
    );
    if (res.status === 401 || res.status === 403) {
      session.clear();
      return reply(
        { message: "Session expired. Please sign in again." },
        res.status,
      );
    }
    const body = await res
      .json()
      .catch(() => ({ message: "Unexpected API response." }));
    return withUpstreamHeaders(reply(body, res.status), res);
  } catch {
    return reply({ message: "Workspace service unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  const session = await resolveAccessToken();
  if ("error" in session) return session.error;

  if (!isStudioOrigin(request.headers.get("origin"), session.config.studio)) {
    return reply({ message: "Invalid origin." }, 403);
  }
  const input = await readWorkspaceBody(request);
  if ("error" in input) return input.error;
  const payload = input.value;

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
      return reply(
        { message: "Session expired. Please sign in again." },
        res.status,
      );
    }
    const body = await res
      .json()
      .catch(() => ({ message: "Unexpected API response." }));
    return withUpstreamHeaders(reply(body, res.status), res);
  } catch {
    return reply({ message: "Workspace service unavailable." }, 503);
  }
}
