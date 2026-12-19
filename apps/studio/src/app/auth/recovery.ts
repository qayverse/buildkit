import { provider, settings } from "./server";
const RECOVERY_WINDOW_SECONDS = 600;
export async function recoveryAccess(
  config: NonNullable<ReturnType<typeof settings>>,
) {
  const client = await provider(config, undefined, "recovery");
  try {
    const session = await client.auth.getSession();
    if (session.error) return { ...client, kind: "unavailable" as const };
    if (!session.data.session) return { ...client, kind: "expired" as const };
    const token = session.data.session.access_token;
    const [identity, verified] = await Promise.all([
      client.auth.getUser(token),
      client.auth.getClaims(token),
    ]);
    const verificationError = identity.error ?? verified.error;
    if (verificationError)
      return {
        ...client,
        kind:
          verificationError.status === 400 ||
          verificationError.status === 401 ||
          verificationError.status === 403
            ? ("expired" as const)
            : ("unavailable" as const),
      };
    if (!verified.data || !identity.data.user)
      return { ...client, kind: "expired" as const };
    const user = identity.data.user;
    const confirmed = Date.parse(user.email_confirmed_at ?? "");
    const requested = Date.parse(user.recovery_sent_at ?? "");
    // Provider-authenticated timestamps require signup confirmation BEFORE the reset request.
    if (
      !Number.isFinite(confirmed) ||
      !Number.isFinite(requested) ||
      confirmed >= requested
    )
      return { ...client, kind: "unconfirmed" as const };
    const methods: unknown = verified.data.claims.amr;
    const now = Math.floor(Date.now() / 1000);
    const recentRecovery =
      Array.isArray(methods) &&
      methods.some(
        (item: unknown) =>
          item &&
          typeof item === "object" &&
          "method" in item &&
          item.method === "recovery" &&
          "timestamp" in item &&
          typeof item.timestamp === "number" &&
          item.timestamp <= now + 30 &&
          item.timestamp >= now - RECOVERY_WINDOW_SECONDS,
      );
    if (!recentRecovery || verified.data.claims.sub !== user.id)
      return { ...client, kind: "expired" as const };
    return { ...client, kind: "ready" as const, email: user.email };
  } catch {
    return { ...client, kind: "unavailable" as const };
  }
}
