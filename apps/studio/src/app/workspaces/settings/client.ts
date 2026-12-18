export class SettingsError extends Error {
  constructor(public status: number) {
    super("Settings request failed");
  }
}
export function failure(error: unknown) {
  if (error instanceof SettingsError) {
    if (error.status === 401)
      return "Your session expired. Sign in again to continue.";
    if (error.status === 403)
      return "Your workspace role does not allow this action. Invitations must be accepted with the invited email address.";
    if (error.status === 404)
      return "This saved item or workspace is no longer available.";
    if (error.status === 409)
      return "This item changed, an invitation already exists, or this action would remove the last owner. Reload and review the current team. Transfer ownership before deleting an owner account.";
    if (error.status === 410)
      return "This invitation or confirmation expired. Request a fresh link.";
    if (error.status === 429)
      return "Too many changes. Wait a minute before trying again.";
    if (error.status === 400)
      return "Review the details, field types and confirmation text.";
  }
  return "Could not save your changes. Check your connection and try again.";
}
export async function settingsApi<T>(
  path: string,
  method = "GET",
  data?: object,
  revision?: number,
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
    },
    body: JSON.stringify(data),
    cache: "no-store",
    signal: AbortSignal.timeout(16000),
  });
  if (!response.ok) throw new SettingsError(response.status);
  return response.json();
}
