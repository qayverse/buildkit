import { isStudioOrigin } from "../../auth/server";
import { uncached } from "../../auth/server";
import { resolveAccessToken, reply } from "../workspaces/session";
import {
  readWorkspaceBody,
  withUpstreamHeaders,
} from "../workspaces/transport";

export async function GET(request: Request) {
  const auth = await resolveAccessToken();
  if ("error" in auth) return auth.error;
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  if (id && !/^[a-z0-9-]{1,80}$/.test(id)) return reply({}, 400);
  const query = new URLSearchParams();
  for (const key of ["industryId", "goal"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  try {
    const result = await uncached(
      auth.config.api +
        "/api/v1/templates" +
        (id ? "/" + id : query.size ? "?" + query : ""),
      { headers: { Authorization: "Bearer " + auth.token } },
    );
    if (result.status === 401) auth.clear();
    return withUpstreamHeaders(
      reply(await result.json(), result.status),
      result,
    );
  } catch {
    return reply({}, 503);
  }
}
export async function POST(request: Request) {
  const auth = await resolveAccessToken();
  if ("error" in auth) return auth.error;
  if (!isStudioOrigin(request.headers.get("origin"), auth.config.studio))
    return reply({}, 403);
  const input = await readWorkspaceBody(request);
  if ("error" in input) return input.error;
  const id = input.value.templateId;
  if (typeof id !== "string" || !/^[a-z0-9-]{1,80}$/.test(id))
    return reply({}, 400);
  try {
    const result = await uncached(
      auth.config.api + "/api/v1/templates/" + id + "/simulate",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + auth.token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ inputs: input.value.inputs ?? {} }),
      },
    );
    return withUpstreamHeaders(
      reply(await result.json(), result.status),
      result,
    );
  } catch {
    return reply({}, 503);
  }
}
