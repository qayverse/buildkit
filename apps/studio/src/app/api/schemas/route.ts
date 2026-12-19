import { uncached } from "../../auth/server";
import { resolveAccessToken, reply } from "../workspaces/session";
export async function GET() {
  const auth = await resolveAccessToken();
  if ("error" in auth) return auth.error;
  try {
    const response = await uncached(
      auth.config.api + "/api/v1/schemas/universal-widget",
      { headers: { Authorization: "Bearer " + auth.token } },
    );
    if (response.status === 401) auth.clear();
    return reply(response.ok ? await response.json() : {}, response.status);
  } catch {
    return reply({}, 503);
  }
}
