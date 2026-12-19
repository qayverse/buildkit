export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter?: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/backend/${path}`, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: init.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const retry = response.headers.get("Retry-After") ?? undefined;
    const message =
      response.status === 429
        ? `Too many requests. ${retry ? `Retry after ${retry} seconds.` : "Wait before trying again."}`
        : response.status === 409
          ? "This record changed or was already saved. Reload the saved version before continuing."
          : response.status === 403
            ? "You do not have access to this workspace or action. Check your workspace and Studio address."
            : (body?.message ??
              body?.error?.message ??
              "Could not complete the request.");
    throw new ApiError(
      typeof message === "string" ? message : "Could not complete the request.",
      response.status,
      retry,
    );
  }
  return response.json();
}

export function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Connection interrupted. Try again.";
}
export function revision(value: number) {
  return { "If-Match": `"${value}"` };
}
export const templateIds = [
  "printing-quote",
  "event-budget",
  "shipping-estimate",
  "product-finder",
  "eligibility-check",
  "product-pricing",
];
