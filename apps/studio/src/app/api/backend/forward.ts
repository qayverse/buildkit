import { settings, provider, uncached } from "../../auth/server";
import { isStudioOrigin } from "../../auth/config";

// Transport only. NestJS owns validation, tenant authorization and persistence.
const uuid =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const workspace = `workspaces/${uuid}`;
const routes: Record<string, RegExp[]> = {
  GET: [
    /^auth\/session$/,
    /^workspaces$/,
    /^templates$/,
    new RegExp(
      `^${workspace}/(profile|overview|usage|widgets|discovery-sessions)$`,
    ),
    new RegExp(`^${workspace}/discovery-sessions/${uuid}$`),
  ],
  POST: [
    /^workspaces$/,
    new RegExp(`^${workspace}/discovery-sessions$`),
    new RegExp(`^${workspace}/discovery-sessions/${uuid}/complete$`),
    new RegExp(`^${workspace}/widgets/${uuid}/simulate$`),
  ],
  PATCH: [
    new RegExp(`^${workspace}/profile$`),
    new RegExp(`^${workspace}/discovery-sessions/${uuid}$`),
  ],
  DELETE: [new RegExp(`^${workspace}/widgets/${uuid}$`)],
};

function reply(message: string, status: number, headers?: HeadersInit) {
  const safeHeaders = new Headers(headers);
  safeHeaders.set("Cache-Control", "private, no-store");
  return Response.json(
    { message },
    {
      status,
      headers: safeHeaders,
    },
  );
}

async function boundedText(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
) {
  if (!body) return "";
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return;
      }
      chunks.push(value);
    }
    const buffer = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    return new TextDecoder().decode(buffer);
  } finally {
    reader.releaseLock();
  }
}

export async function forward(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const path = (await context.params).path.join("/");
  if (!routes[request.method]?.some((rule) => rule.test(path)))
    return reply("Endpoint unavailable.", 404);
  const config = settings();
  if (!config)
    return reply(
      "Account connection is not configured. Configure Studio and restart it.",
      503,
    );
  const write = request.method !== "GET";
  if (write && !isStudioOrigin(request.headers.get("origin"), config.studio))
    return reply("Invalid origin. Open the configured Studio address.", 403);
  if (
    write &&
    request.method !== "DELETE" &&
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return reply("Expected JSON.", 415);
  const search = new URL(request.url).search;
  if (search.length > 2048) return reply("Request query is too large.", 414);
  try {
    const body =
      write && request.method !== "DELETE"
        ? await boundedText(request.body, 16384)
        : undefined;
    if (write && request.method !== "DELETE" && body === undefined)
      return reply("Request is too large.", 413);
    if (body !== undefined) {
      try {
        JSON.parse(body);
      } catch {
        return reply("Invalid JSON.", 400);
      }
    }
    const { auth, clear } = await provider(config);
    const { data, error } = await auth.getSession();
    if (error && (!error.status || error.status >= 500 || error.status === 429))
      return reply("Account service unavailable. Try again shortly.", 503);
    if (!data.session) {
      clear();
      return reply("Session expired. Sign in to continue.", 401);
    }
    const headers = new Headers({
      Authorization: `Bearer ${data.session.access_token}`,
    });
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const revision = request.headers.get("if-match");
    if (revision) {
      if (!/^"[1-9]\d{0,9}"$/.test(revision))
        return reply("Invalid revision.", 400);
      headers.set("If-Match", revision);
    }
    const upstream = await uncached(`${config.api}/api/v1/${path}${search}`, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
    });
    const responseHeaders = new Headers({
      "Cache-Control": "private, no-store",
    });
    for (const name of ["ETag", "Retry-After", "X-Request-Id"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    if (upstream.status === 401) {
      await upstream.body?.cancel();
      clear();
      return reply("Session expired. Sign in to continue.", 401);
    }
    if (upstream.status >= 500) {
      await upstream.body?.cancel();
      return reply(
        "Workspace service unavailable. Try again shortly.",
        503,
        responseHeaders,
      );
    }
    const text = await boundedText(upstream.body, 2 * 1024 * 1024);
    if (text === undefined)
      return reply("Response is too large. Narrow your request.", 502);
    if (upstream.status === 204)
      return new Response(null, { status: 204, headers: responseHeaders });
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return reply("Unexpected API response.", 502);
    }
    return Response.json(json, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return reply(
      "Connection interrupted. Check the connection and reload before retrying a save.",
      503,
    );
  }
}
