import { reply } from "./session";
export async function readRequestBytes(
  request: Request,
  maxBytes: number,
): Promise<{ bytes: ArrayBuffer } | { error: Response }> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(declared) || declared < 0 || declared > maxBytes)
    return { error: reply({}, 413) };
  const reader = request.body?.getReader();
  if (!reader) return { error: reply({}, 400) };
  const chunks: Uint8Array[] = [];
  let length = 0,
    expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel();
  }, 15000);
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > maxBytes) {
        await reader.cancel();
        return { error: reply({}, 413) };
      }
      chunks.push(part.value);
    }
    if (expired) return { error: reply({}, 408) };
    const bytes = new ArrayBuffer(length),
      view = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      view.set(chunk, offset);
      offset += chunk.length;
    }
    return { bytes };
  } catch {
    return { error: reply({}, 400) };
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}
export async function readWorkspaceBody(
  request: Request,
  maxBytes = 32768,
): Promise<{ value: Record<string, unknown> } | { error: Response }> {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return { error: reply({}, 415) };
  const result = await readRequestBytes(request, maxBytes);
  if ("error" in result) return result;
  try {
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(result.bytes),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      return { error: reply({}, 400) };
    return { value: value as Record<string, unknown> };
  } catch {
    return { error: reply({}, 400) };
  }
}
export function withUpstreamHeaders(
  response: Response,
  upstream: Response,
): Response {
  const retry = upstream.headers.get("retry-after");
  if (retry && /^\d{1,6}$/.test(retry))
    response.headers.set("Retry-After", retry);
  const id = upstream.headers.get("x-request-id");
  if (id && /^[A-Za-z0-9_-]{8,64}$/.test(id))
    response.headers.set("X-Request-Id", id);
  const etag = upstream.headers.get("etag");
  if (etag && /^"[1-9]\d*"$/.test(etag)) response.headers.set("ETag", etag);
  return response;
}
