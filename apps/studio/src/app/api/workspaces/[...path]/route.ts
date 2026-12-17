import { uncached } from "../../../auth/server";
import { resolveAccessToken, reply } from "../session";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
async function forward(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const [workspace, resource, id, action] = path;
  const { method, headers } = request;
  const allowed =
    uuid.test(workspace) &&
    ((resource === "profile" && path.length === 2 && method === "GET") ||
      (resource === "discovery-sessions" &&
        ((path.length === 2 && ["GET", "POST"].includes(method)) ||
          (uuid.test(id) &&
            ((path.length === 3 && ["GET", "PATCH"].includes(method)) ||
              (path.length === 4 &&
                action === "complete" &&
                method === "POST"))))));
  if (!allowed) return reply({}, 404);
  const auth = await resolveAccessToken();
  if ("error" in auth) return auth.error;
  const outbound = new Headers({ Authorization: "Bearer " + auth.token });
  let body: string | undefined;
  if (method !== "GET") {
    if (headers.get("origin") !== auth.config.studio) return reply({}, 403);
    if (headers.get("content-type") !== "application/json")
      return reply({}, 415);
    const length = Number(headers.get("content-length"));
    if (!length || length > 32768) return reply({}, 413);
    if (id) {
      const revision = headers.get("if-match");
      if (!revision || !/^"[1-9]\d*"$/.test(revision)) return reply({}, 428);
      outbound.set("If-Match", revision);
    }
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || Array.isArray(input))
      return reply({}, 400);
    body = JSON.stringify(input);
    outbound.set("Content-Type", "application/json");
  }
  try {
    const result = await uncached(
      auth.config.api + "/api/v1/workspaces/" + path.join("/"),
      { method, headers: outbound, body },
    );
    if (result.status === 401) auth.clear();
    if (!result.ok) return reply({}, result.status);
    const payload = await result.json();
    if (
      (resource === "discovery-sessions" &&
        ![...(payload.items ?? [payload.session ?? payload])].every(
          (s) => s.workspaceId === workspace,
        )) ||
      (payload.widget && payload.widget.workspaceId !== workspace)
    )
      return reply({}, 502);
    const response = reply(payload, result.status);
    const tag = result.headers.get("etag");
    if (tag) response.headers.set("etag", tag);
    return response;
  } catch {
    return reply({}, 503);
  }
}
export { forward as GET, forward as POST, forward as PATCH };
