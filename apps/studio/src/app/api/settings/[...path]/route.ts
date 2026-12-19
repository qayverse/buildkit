import { isStudioOrigin } from "../../../auth/server";
import { resolveAccessToken, reply } from "../../workspaces/session";
import {
  readWorkspaceBody,
  withUpstreamHeaders,
} from "../../workspaces/transport";
import { uncached } from "../../../auth/server";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
async function forward(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const method = request.method;
  const [root, sub, id, action] = path;
  const allowed =
    (root === "account" &&
      ((path.length === 1 && ["GET", "PATCH"].includes(method)) ||
        (sub === "deletions" &&
          ((path.length === 2 && method === "POST") ||
            (uuid.test(id) &&
              ((path.length === 3 && method === "GET") ||
                (path.length === 4 &&
                  action === "confirm" &&
                  method === "POST"))))))) ||
    (root === "invitations" &&
      path.length === 2 &&
      ((sub === "preview" && method === "GET") ||
        (sub === "accept" && method === "POST")));
  if (!allowed) return reply({}, 404);
  const auth = await resolveAccessToken();
  if ("error" in auth) return auth.error;
  const headers = new Headers({ Authorization: "Bearer " + auth.token });
  let body: string | undefined;
  if (method !== "GET") {
    if (!isStudioOrigin(request.headers.get("origin"), auth.config.studio))
      return reply({}, 403);
    const input = await readWorkspaceBody(request);
    if ("error" in input) return input.error;
    body = JSON.stringify(input.value);
    headers.set("Content-Type", "application/json");
    if (method === "PATCH") {
      const rev = request.headers.get("if-match");
      if (!rev || !/^"[1-9]\d*"$/.test(rev)) return reply({}, 428);
      headers.set("If-Match", rev);
    }
  }
  let suffix = "";
  if (root === "invitations" && sub === "preview") {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({}, 400);
    suffix = "?token=" + token;
  }
  try {
    const result = await uncached(
      auth.config.api + "/api/v1/" + path.join("/") + suffix,
      {
        method,
        headers,
        body,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      },
    );
    if (result.status === 401) auth.clear();
    if (!result.ok)
      return withUpstreamHeaders(reply({}, result.status), result);
    return reply(await result.json(), result.status);
  } catch {
    return reply({}, 503);
  }
}
export { forward as GET, forward as POST, forward as PATCH };
