import { uncached } from "../../../auth/server";
import { resolveAccessToken, reply } from "../session";
import { readWorkspaceBody, withUpstreamHeaders } from "../transport";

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
    ((resource === "widgets" &&
      ((path.length === 2 && ["GET", "POST"].includes(method)) ||
        (uuid.test(id) &&
          ((path.length === 3 && ["GET", "DELETE"].includes(method)) ||
            (path.length === 4 &&
              (([
                "simulate",
                "duplicate",
                "archive",
                "restore",
                "checkpoints",
                "validate-rules",
              ].includes(action) &&
                method === "POST") ||
                (["rename", "draft"].includes(action) &&
                  method === "PATCH"))) ||
            (path.length === 6 &&
              action === "checkpoints" &&
              /^[1-9]\d{0,5}$/.test(path[4]) &&
              path[5] === "restore" &&
              method === "POST"))))) ||
      (resource === "templates" &&
        ((path.length === 3 && id === "favorites" && method === "GET") ||
          (path.length === 4 &&
            /^[a-z0-9-]{1,80}$/.test(id) &&
            action === "favorite" &&
            ["POST", "DELETE"].includes(method)))) ||
      (resource === "profile" && path.length === 2 && method === "GET") ||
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
    if (
      (resource === "discovery-sessions" && id) ||
      (resource === "widgets" &&
        id &&
        !["simulate", "duplicate", "validate-rules"].includes(action ?? "") &&
        !(action === "checkpoints" && path.length === 4))
    ) {
      const revision = headers.get("if-match");
      if (!revision || !/^"[1-9]\d*"$/.test(revision)) return reply({}, 428);
      outbound.set("If-Match", revision);
    }
    const input = await readWorkspaceBody(request);
    if ("error" in input) return input.error;
    body = JSON.stringify(input.value);
    outbound.set("Content-Type", "application/json");
  }
  try {
    const query = new URLSearchParams();
    const params = new URL(request.url).searchParams;
    if (resource === "widgets" && path.length === 2)
      for (const key of ["q", "status", "sort", "cursor", "limit"]) {
        const value = params.get(key);
        if (value) query.set(key, value);
      }
    const suffix = query.size ? "?" + query.toString() : "";
    const result = await uncached(
      auth.config.api + "/api/v1/workspaces/" + path.join("/") + suffix,
      { method, headers: outbound, body },
    );
    if (result.status === 401) auth.clear();
    if (!result.ok)
      return withUpstreamHeaders(reply({}, result.status), result);
    const payload = await result.json();
    if (
      (resource === "discovery-sessions" &&
        ![...(payload.items ?? [payload.session ?? payload])].every(
          (s) => s.workspaceId === workspace,
        )) ||
      (payload.widget && payload.widget.workspaceId !== workspace)
    )
      return reply({}, 502);
    if (
      resource === "widgets" &&
      !["simulate", "validate-rules", "checkpoints"].includes(action) &&
      method !== "DELETE" &&
      !(payload.items ?? [payload]).every(
        (item: { workspaceId?: string }) => item.workspaceId === workspace,
      )
    )
      return reply({}, 502);
    if (
      resource === "widgets" &&
      method === "DELETE" &&
      (payload.deleted !== true || payload.id !== id)
    )
      return reply({}, 502);
    if (
      action === "simulate" &&
      (payload.isSample !== true || payload.sideEffectsRecorded !== false)
    )
      return reply({}, 502);
    const response = reply(payload, result.status);
    return withUpstreamHeaders(response, result);
  } catch {
    return reply({}, 503);
  }
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
