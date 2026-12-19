import { createClient, type AuthError } from "@supabase/supabase-js";
import { settings, provider, uncached } from "./server";
import { isStudioOrigin } from "./config";

function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
const fail = (message: string, status = 400) => reply({ message }, status);
const offline = () =>
  fail("Account service unavailable. Please try again shortly.", 503);
function problem(error: AuthError) {
  if (error.status === 429)
    return fail("Too many attempts. Wait a minute and try again.", 429);
  if (!error.status || error.status >= 500) return offline();
  if (error.code === "weak_password")
    return fail(
      "Choose a stronger password with a mix of letters, numbers and symbols.",
    );
  if (error.code === "email_not_confirmed")
    return fail(
      "Confirm your email first. Use Verify email to request a new code.",
    );
  return fail(
    "We could not verify these details. Check your email, password or code and try again.",
  );
}
export async function POST(request: Request) {
  const config = settings();
  if (!config) return offline();
  if (!isStudioOrigin(request.headers.get("origin"), config.studio))
    return fail("Invalid origin.", 403);
  if (request.headers.get("content-type") !== "application/json")
    return fail("Expected JSON.", 415);
  const length = Number(request.headers.get("content-length"));
  if (!length || length > 4096) return fail("Invalid request size.", 413);
  const body = await request.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    Object.values(body).some((v) => typeof v !== "string")
  )
    return fail("Check the form and try again.");
  const { action, password = "", token = "" } = body;
  const email = typeof body.email === "string" ? body.email.trim() : "";
  try {
    const { auth, clear } = await provider(config);
    if (action === "logout") {
      try {
        const { error } = await auth.signOut({ scope: "local" });
        return reply({ step: error ? "local" : "out" });
      } catch {
        return reply({ step: "local" });
      } finally {
        clear();
      }
    }
    if (action === "session") {
      const { data, error } = await auth.getSession();
      if (
        error &&
        (!error.status || error.status >= 500 || error.status === 429)
      )
        return offline();
      const expired = () => {
        clear();
        return fail(
          "Session expired or access disabled. Sign in again or contact your administrator.",
          401,
        );
      };
      if (!data.session) return expired();
      const access = data.session.access_token;
      const identity = await auth.getUser(access);
      if (identity.error)
        return identity.error.status === 401 || identity.error.status === 403
          ? expired()
          : offline();
      const result = await uncached(config.api + "/api/v1/auth/session", {
        headers: { Authorization: "Bearer " + access },
      });
      if (result.status === 401 || result.status === 403) return expired();
      if (!result.ok) return offline();
      const { user, memberships } = await result.json();
      if (
        !user ||
        user.id !== identity.data.user.id ||
        !Array.isArray(memberships)
      )
        return offline();
      return reply({
        account: {
          email: identity.data.user.email,
          workspaces: memberships
            .filter(
              (m) =>
                m.status === "active" &&
                m.workspaceStatus === "active" &&
                typeof m.workspaceName === "string",
            )
            .map((m) => m.workspaceName),
        },
      });
    }
    if (action === "google") {
      const { data, error } = await auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: request.headers.get("origin") + "/auth/callback",
          skipBrowserRedirect: true,
        },
      });
      if (error) return problem(error);
      if (new URL(data.url).origin !== config.url) return offline();
      return reply({ redirect: data.url });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return fail("Enter a valid email address.");
    if (
      ["signup", "login", "reset"].includes(action) &&
      (typeof password !== "string" ||
        password.length > 128 ||
        password.length < (action === "login" ? 1 : 12))
    )
      return fail("Check the password length.");
    if (["verify", "reset"].includes(action) && !/^\d{6,10}$/.test(token))
      return fail("Enter the numeric code from your email.");
    switch (action) {
      case "login": {
        const { error } = await auth.signInWithPassword({ email, password });
        return error ? problem(error) : reply({ step: "account" });
      }
      case "signup": {
        const { data, error } = await auth.signUp({ email, password });
        if (error && error.code !== "user_already_exists")
          return problem(error);
        return reply({ step: data.session ? "account" : "verify" });
      }
      case "verify": {
        const { error } = await auth.verifyOtp({
          type: "signup",
          email,
          token,
        });
        return error ? problem(error) : reply({ step: "account" });
      }
      case "resend":
      case "forgot": {
        const { error } =
          action === "forgot"
            ? await auth.resetPasswordForEmail(email)
            : await auth.resend({ type: "signup", email });
        if (
          error &&
          ![
            "user_not_found",
            "email_exists",
            "email_address_not_authorized",
            "email_already_confirmed",
          ].includes(error.code ?? "")
        )
          return problem(error);
        return reply({ step: action === "forgot" ? "reset" : "verify" });
      }
      case "reset": {
        // A recovery session must never become the browser's signed-in session.
        const recovery = createClient(config.url, config.key, {
          global: { fetch: uncached },
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        }).auth;
        const verified = await recovery.verifyOtp({
          type: "recovery",
          email,
          token,
        });
        if (verified.error) return problem(verified.error);
        if (!verified.data.session) return offline();
        const updated = await recovery.updateUser({ password });
        if (updated.error) {
          await recovery.signOut({ scope: "local" });
          return fail(
            "Password unchanged. Request a new code and choose a different, stronger password.",
          );
        }
        clear();
        const revoked = await recovery
          .signOut({ scope: "global" })
          .catch(() => ({ error: true }));
        return reply({ step: revoked.error ? "warning" : "changed" });
      }
      default:
        return fail("Unknown request.");
    }
  } catch {
    return offline();
  }
}
