export async function send(
  action: string,
  fields: Record<string, string> = {},
  signal?: AbortSignal,
) {
  const response = await fetch("/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(35000)])
      : AbortSignal.timeout(35000),
  });
  return { ...(await response.json()), status: response.status };
}
