import { isStudioOrigin } from "../../../auth/server";
import { reply } from "../../workspaces/session";
import { readWorkspaceBody } from "../../workspaces/transport";
export async function POST(request: Request) {
  if (
    !isStudioOrigin(
      request.headers.get("origin"),
      process.env.STUDIO_ORIGIN ?? "",
    )
  )
    return reply({}, 403);
  const input = await readWorkspaceBody(request);
  if ("error" in input) return input.error;
  const token = input.value.token;
  if (
    typeof token !== "string" ||
    token.length > 512 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
  )
    return reply({}, 400);
  const configured = process.env.BUILDKIT_API_URL;
  if (!configured) return reply({}, 503);
  try {
    const url = new URL(configured);
    if (
      url.protocol !== "https:" &&
      !(
        process.env.NODE_ENV !== "production" &&
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname)
      )
    )
      return reply({}, 503);
    const result = await fetch(
      url.origin +
        "/api/v1/public/notifications/unsubscribe?token=" +
        encodeURIComponent(token),
      {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      },
    );
    await result.body?.cancel();
    return reply({ unsubscribed: result.ok }, result.status);
  } catch {
    return reply({}, 503);
  }
}
