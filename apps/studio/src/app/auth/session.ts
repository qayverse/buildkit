import { provider, settings, uncached } from "./server";
type Result =
  | {
      kind: "authenticated";
      account: { email: string | undefined; workspaces: string[] };
    }
  | { kind: "expired" }
  | { kind: "unavailable" };
// A cookie supplies a token, never proof of identity or tenant access.
export async function verifySession(
  config: NonNullable<ReturnType<typeof settings>>,
  auth: Awaited<ReturnType<typeof provider>>["auth"],
): Promise<Result> {
  try {
    const { data, error } = await auth.getSession();
    if (error && (!error.status || error.status >= 500 || error.status === 429))
      return { kind: "unavailable" };
    if (!data.session) return { kind: "expired" };
    const token = data.session.access_token;
    const identity = await auth.getUser(token);
    if (identity.error)
      return {
        kind:
          identity.error.status === 401 || identity.error.status === 403
            ? "expired"
            : "unavailable",
      };
    const result = await uncached(config.api + "/api/v1/auth/session", {
      headers: { Authorization: "Bearer " + token },
    });
    if (result.status === 401 || result.status === 403)
      return { kind: "expired" };
    if (!result.ok) return { kind: "unavailable" };
    const { user, memberships } = await result.json();
    if (
      !user ||
      user.id !== identity.data.user.id ||
      !Array.isArray(memberships)
    )
      return { kind: "unavailable" };
    return {
      kind: "authenticated",
      account: {
        email: identity.data.user.email,
        workspaces: memberships
          .filter(
            (m) =>
              m &&
              m.status === "active" &&
              m.workspaceStatus === "active" &&
              typeof m.workspaceName === "string",
          )
          .map((m) => m.workspaceName),
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}
