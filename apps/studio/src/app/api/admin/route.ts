import { isStudioOrigin } from "../../auth/server";
import { uncached } from "../../auth/server";
import { resolveAccessToken, reply } from "../workspaces/session";
import {
  readWorkspaceBody,
  withUpstreamHeaders,
} from "../workspaces/transport";
async function forward(request: Request) {
  const session = await resolveAccessToken();
  if ("error" in session) return session.error;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${session.token}`,
  };
  let body: string | undefined;
  const query = new URLSearchParams();
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope) {
    if (!/^[0-9a-f-]{36}$/i.test(scope)) return reply({}, 400);
    query.set("scope", scope);
  }
  if (request.method === "POST") {
    if (!isStudioOrigin(request.headers.get("origin"), session.config.studio))
      return reply({}, 403);
    const payload = await readWorkspaceBody(request, 8192);
    if ("error" in payload) return payload.error;
    body = JSON.stringify(payload.value);
    headers["Content-Type"] = "application/json";
    for (const key of ["if-match", "idempotency-key"]) {
      const value = request.headers.get(key);
      if (!value || value.length > 128) return reply({}, 400);
      headers[key] = value;
    }
  }
  try {
    const result = await uncached(
      session.config.api + "/api/v1/admin" + (query.size ? "?" + query : ""),
      {
        method: request.method,
        headers,
        body,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      },
    );
    if (result.status === 401) session.clear();
    const text = await result.text();
    if (text.length > 500000) return reply({}, 502);
    return withUpstreamHeaders(reply(JSON.parse(text), result.status), result);
  } catch {
    return reply(
      {
        message:
          "Administration is temporarily unavailable. Try again shortly.",
      },
      503,
    );
  }
}
export { forward as GET, forward as POST };
