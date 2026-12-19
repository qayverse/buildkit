import { provider, settings, uncached } from "./server";
type VerificationFailure =
  | "provider_session_unavailable"
  | "provider_identity_unavailable"
  | "backend_session_unavailable"
  | "identity_mismatch"
  | "verification_exception";
type Result =
  | {
      kind: "authenticated";
      account: { email: string | undefined; workspaces: string[] };
    }
  | { kind: "expired" }
  | { kind: "unavailable"; reason: VerificationFailure };
// A cookie supplies a token, never proof of identity or tenant access.
export async function verifySession(
  config: NonNullable<ReturnType<typeof settings>>,
  auth: Awaited<ReturnType<typeof provider>>["auth"],
): Promise<Result> {
  try {
    const { data, error } = await auth.getSession();
    if (error && (!error.status || error.status >= 500 || error.status === 429))
      return { kind: "unavailable", reason: "provider_session_unavailable" };
    if (!data.session) return { kind: "expired" };
    const token = data.session.access_token;
    const identity = await auth.getUser(token);
    if (identity.error) {
      if (identity.error.status === 401 || identity.error.status === 403)
        return { kind: "expired" };
      return { kind: "unavailable", reason: "provider_identity_unavailable" };
    }
    if (!identity.data.user.email_confirmed_at) return { kind: "expired" };
    const result = await uncached(config.api + "/api/v1/auth/session", {
      headers: { Authorization: "Bearer " + token },
    });
    if (result.status === 401 || result.status === 403)
      return { kind: "expired" };
    if (!result.ok)
      return { kind: "unavailable", reason: "backend_session_unavailable" };
    const { user, memberships } = await result.json();
    if (
      !user ||
      user.id !== identity.data.user.id ||
      !Array.isArray(memberships)
    )
      return { kind: "unavailable", reason: "identity_mismatch" };
    return {
      kind: "authenticated",
      account: {
        email: identity.data.user.email,
        workspaces: memberships
          .filter(
            (membership) =>
              membership &&
              membership.status === "active" &&
              membership.workspaceStatus === "active" &&
              typeof membership.workspaceName === "string",
          )
          .map((membership) => membership.workspaceName),
      },
    };
  } catch {
    return { kind: "unavailable", reason: "verification_exception" };
  }
}
