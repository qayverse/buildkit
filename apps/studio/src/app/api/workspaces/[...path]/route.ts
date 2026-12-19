import { isStudioOrigin } from "../../../auth/server";
import { uncached } from "../../../auth/server";
import { resolveAccessToken, reply } from "../session";
import {
  readWorkspaceBody,
  readRequestBytes,
  withUpstreamHeaders,
} from "../transport";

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
    ((resource === "preview-links" &&
      path.length === 3 &&
      uuid.test(id) &&
      method === "DELETE") ||
      (path.length === 2 &&
        method === "GET" &&
        ["overview", "activity", "usage", "search"].includes(resource)) ||
      (resource === "widgets" &&
        uuid.test(id) &&
        ((path.length === 4 &&
          ["publish", "unpublish", "rollback", "preview-links"].includes(
            action,
          ) &&
          method === "POST") ||
          (path.length === 6 &&
            action === "versions" &&
            uuid.test(path[4]) &&
            path[5] === "approve" &&
            method === "POST"))) ||
      (resource === "billing" &&
        ((path.length === 2 && ["GET", "POST"].includes(method)) ||
          (path.length === 3 &&
            ["checkout", "portal"].includes(id) &&
            method === "POST") ||
          (path.length === 4 &&
            ["sessions", "invoices"].includes(id) &&
            uuid.test(action) &&
            method === "GET") ||
          (path.length === 5 &&
            id === "sessions" &&
            uuid.test(action) &&
            path[4] === "complete" &&
            method === "POST"))) ||
      (resource === "settings" && path.length === 2 && method === "GET") ||
      (resource === "data" &&
        path.length === 3 &&
        ((id === "export" && method === "GET") ||
          (id === "deletion" && method === "POST"))) ||
      (resource === "members" &&
        ((path.length === 2 && method === "GET") ||
          (path.length === 3 &&
            uuid.test(id) &&
            ["PATCH", "DELETE"].includes(method)))) ||
      (resource === "invitations" &&
        ((path.length === 2 && method === "POST") ||
          (uuid.test(id) &&
            ((path.length === 3 && method === "DELETE") ||
              (path.length === 4 &&
                action === "resend" &&
                method === "POST"))))) ||
      (resource === "webhooks" &&
        ((path.length === 2 && ["GET", "POST"].includes(method)) ||
          (uuid.test(id) &&
            ((path.length === 3 && ["PATCH", "DELETE"].includes(method)) ||
              (path.length === 4 &&
                ((["rotate", "test"].includes(action) && method === "POST") ||
                  (action === "deliveries" && method === "GET"))))))) ||
      (resource === "profile" &&
        ((path.length === 2 && method === "PATCH") ||
          (path.length === 3 &&
            ["history", "impacts"].includes(id) &&
            method === "GET") ||
          (path.length === 5 &&
            id === "impacts" &&
            uuid.test(action) &&
            path[4] === "apply" &&
            method === "POST"))) ||
      (resource === "widgets" &&
        path.length === 4 &&
        uuid.test(id) &&
        action === "profile-bindings" &&
        ["GET", "PUT"].includes(method)) ||
      (resource === "widgets" &&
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
                  (action === "draft" && method === "PUT") ||
                  (["rename", "draft"].includes(action) &&
                    method === "PATCH"))) ||
              (path.length === 6 &&
                action === "checkpoints" &&
                /^[1-9]\d{0,5}$/.test(path[4]) &&
                path[5] === "restore" &&
                method === "POST"))))) ||
      (resource === "leads" &&
        ((path.length === 2 && method === "GET") ||
          (path.length === 3 && id === "export" && method === "GET") ||
          (uuid.test(id) &&
            ((path.length === 3 && ["GET", "PATCH"].includes(method)) ||
              (path.length === 4 && action === "notes" && method === "POST") ||
              (path.length === 4 &&
                action === "personal-data" &&
                method === "DELETE"))))) ||
      (resource === "analytics" &&
        (path.length === 2 || (path.length === 3 && id === "tools")) &&
        method === "GET") ||
      (resource === "notifications" &&
        path.length === 3 &&
        ((id === "preferences" && ["GET", "PUT"].includes(method)) ||
          (id === "deliveries" && method === "GET"))) ||
      (resource === "ai" &&
        path.length === 3 &&
        ["generate-draft", "propose-edit"].includes(id) &&
        method === "POST") ||
      (resource === "rate-cards" &&
        ((path.length === 2 && method === "GET") ||
          (path.length === 3 && id === "upload-url" && method === "POST") ||
          (uuid.test(id) &&
            ((path.length === 3 && method === "GET") ||
              (path.length === 4 && action === "diff" && method === "GET"))) ||
          (id === "jobs" &&
            uuid.test(action) &&
            ((path.length === 4 && method === "GET") ||
              (path.length === 5 &&
                ((["process", "confirm", "cancel"].includes(path[4]) &&
                  method === "POST") ||
                  (path[4] === "content" && method === "PUT"))))))) ||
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
  let body: string | ArrayBuffer | undefined;
  if (method !== "GET") {
    if (!isStudioOrigin(headers.get("origin"), auth.config.studio))
      return reply({}, 403);
    if (
      resource === "billing" &&
      (path.length === 2 || ["checkout", "portal"].includes(id))
    ) {
      const key = headers.get("idempotency-key"),
        revision = headers.get("if-match");
      if (!key || !uuid.test(key)) return reply({}, 400);
      if (!revision || !/^"[1-9]\d*"$/.test(revision)) return reply({}, 428);
      outbound.set("Idempotency-Key", key);
      outbound.set("If-Match", revision);
    }
    if (
      (resource === "profile" && method !== "GET") ||
      (resource === "members" && uuid.test(id)) ||
      (resource === "invitations" && uuid.test(id)) ||
      (resource === "webhooks" && uuid.test(id) && action !== "test") ||
      (resource === "leads" &&
        uuid.test(id) &&
        ["PATCH", "DELETE"].includes(method)) ||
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
    if (
      resource === "rate-cards" &&
      path[4] === "content" &&
      method === "PUT"
    ) {
      if (headers.get("content-type") !== "application/octet-stream")
        return reply({}, 415);
      const input = await readRequestBytes(request, 10 * 1024 * 1024);
      if ("error" in input) return input.error;
      body = input.bytes;
      outbound.set("Content-Type", "application/octet-stream");
    } else {
      const input = await readWorkspaceBody(
        request,
        resource === "widgets" || resource === "rate-cards"
          ? 256 * 1024
          : 32768,
      );
      if ("error" in input) return input.error;
      body = JSON.stringify(input.value);
      outbound.set("Content-Type", "application/json");
    }
  }
  try {
    const query = new URLSearchParams();
    const params = new URL(request.url).searchParams;
    if (["overview", "activity", "search"].includes(resource)) {
      const keys =
        resource === "overview"
          ? ["days"]
          : resource === "activity"
            ? ["limit", "cursor"]
            : ["q", "limit"];
      for (const key of keys) {
        const value = params.get(key);
        if (value) query.set(key, value);
      }
    }
    if (resource === "widgets" && path.length === 2)
      for (const key of ["q", "status", "sort", "cursor", "limit"]) {
        const value = params.get(key);
        if (value) query.set(key, value);
      }
    if (resource === "rate-cards" && action === "diff")
      for (const key of ["fromVersion", "toVersion"]) {
        const value = params.get(key);
        if (value) query.set(key, value);
      }
    const keys =
      resource === "leads"
        ? ["q", "status", "widgetId", "cursor", "limit", "followUp"]
        : resource === "analytics"
          ? id === "tools"
            ? ["cursor"]
            : ["days", "widgetId"]
          : resource === "profile"
            ? ["cursor"]
            : [];
    for (const key of keys) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    const suffix = query.size ? "?" + query.toString() : "";
    const result = await uncached(
      auth.config.api + "/api/v1/workspaces/" + path.join("/") + suffix,
      {
        method,
        headers: outbound,
        body,
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(
            resource === "data" ? 65000 : resource === "ai" ? 45000 : 15000,
          ),
        ]),
      },
    );
    if (result.status === 401) auth.clear();
    if (!result.ok)
      return withUpstreamHeaders(reply({}, result.status), result);
    if (resource === "billing" && id === "invoices" && result.ok)
      return new Response(result.body, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition":
            "attachment; filename=buildkit-local-invoice.txt",
          "Cache-Control": "no-store",
        },
      });
    if (resource === "data" && id === "export")
      return new Response(result.body, {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Content-Disposition":
            "attachment; filename=buildkit-workspace.ndjson",
          "Cache-Control": "no-store",
        },
      });
    if (resource === "leads" && id === "export")
      return new Response(result.body, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=buildkit-leads.csv",
          "Cache-Control": "no-store",
        },
      });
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
      ![
        "publish",
        "unpublish",
        "rollback",
        "preview-links",
        "versions",
      ].includes(action) &&
      ![
        "simulate",
        "validate-rules",
        "checkpoints",
        "profile-bindings",
      ].includes(action) &&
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
    if (
      resource === "widgets" &&
      [
        "publish",
        "unpublish",
        "rollback",
        "preview-links",
        "versions",
      ].includes(action) &&
      payload.widgetId !== id
    )
      return reply({}, 502);
    const response = reply(payload, result.status);
    return withUpstreamHeaders(response, result);
  } catch {
    return reply({}, 503);
  }
}
export {
  forward as GET,
  forward as POST,
  forward as PATCH,
  forward as DELETE,
  forward as PUT,
};
