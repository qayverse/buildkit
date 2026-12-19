import { isStudioOrigin } from "./server";
import type { AuthError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { recoveryAccess } from "./recovery";
import { settings, provider } from "./server";
import { verifySession } from "./session";
import { returnDestination, signupDestination } from "./paths";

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
      "Confirm your email using the link in your inbox. You can request a new confirmation link.",
    );
  return fail(
    "We could not verify these details. Check your sign-in details or request a fresh email link.",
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
  const { action, password = "" } = body;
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
      const result = await verifySession(config, auth);
      if (result.kind === "unavailable") return offline();
      if (result.kind === "expired") {
        clear();
        return fail(
          "Session expired or access disabled. Sign in again or contact your administrator.",
          401,
        );
      }
      return reply({ account: result.account });
    }
    if (action === "google")
      return fail("Google sign-in is coming in V2.", 403);
    if (action === "recovery-session" || action === "reset") {
      const recovery = await recoveryAccess(config);
      if (recovery.kind === "unavailable") return offline();
      if (recovery.kind !== "ready") {
        recovery.clear(false);
        return fail(
          recovery.kind === "unconfirmed"
            ? "Confirm your signup email before requesting a password reset, then request a fresh reset link."
            : "Open a valid, recent password-reset link from your email first.",
          403,
        );
      }
      if (action === "recovery-session") return reply({ recovery: true });
      if (password.length < 12 || password.length > 128)
        return fail("Use between 12 and 128 characters.");
      const updated = await recovery.auth.updateUser({ password });
      if (updated.error) return problem(updated.error);
      const revoked = await recovery.auth
        .signOut({ scope: "global" })
        .catch(() => ({ error: true }));
      recovery.clear();
      clear();
      return reply({ step: revoked.error ? "warning" : "changed" });
    }
    if (action === "confirmation-status") {
      const result = await verifySession(config, auth);
      if (result.kind === "unavailable") return offline();
      return reply({ confirmed: result.kind === "authenticated" });
    }
    if (action === "verify")
      return fail(
        "Open the confirmation link in your email. No code is required.",
      );
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return fail("Enter a valid email address.");
    if (
      ["signup", "login", "reset"].includes(action) &&
      (typeof password !== "string" ||
        password.length > 128 ||
        password.length < (action === "login" ? 1 : 12))
    )
      return fail("Check the password length.");

    switch (action) {
      case "login": {
        const { data, error } = await auth.signInWithPassword({
          email,
          password,
        });
        if (!error && !data.user?.email_confirmed_at) {
          clear();
          return fail("Confirm your email before signing in.", 403);
        }
        return error
          ? problem(error)
          : reply({ redirect: returnDestination(body.returnTo) });
      }
      case "signup": {
        const studio = request.headers.get("origin") ?? config.studio;
        const { data, error } = await auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo:
              studio +
              "/auth/callback?returnTo=" +
              encodeURIComponent(signupDestination(body.returnTo)),
          },
        });
        (await cookies()).set("bk-email-flow", "auth", {
          httpOnly: true,
          secure: config.studio.startsWith("https:"),
          sameSite: "lax",
          path: "/",
          maxAge: 600,
        });
        if (error && error.code !== "user_already_exists")
          return problem(error);
        if (data.session && !data.user?.email_confirmed_at) {
          clear();
          return reply({ step: "verify" });
        }
        return reply(
          data.session
            ? { redirect: signupDestination(body.returnTo) }
            : { step: "verify" },
        );
      }
      case "resend":
      case "forgot": {
        const studio = request.headers.get("origin") ?? config.studio;
        const recovery =
          action === "forgot"
            ? await provider(config, undefined, "recovery")
            : null;
        recovery?.clear();
        const { error } = recovery
          ? await recovery.auth.resetPasswordForEmail(email, {
              redirectTo: studio + "/auth/recovery/callback",
            })
          : await auth.resend({
              type: "signup",
              email,
              options: {
                emailRedirectTo:
                  studio +
                  "/auth/callback?returnTo=" +
                  encodeURIComponent(signupDestination(body.returnTo)),
              },
            });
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
        (await cookies()).set("bk-email-flow", recovery ? "recovery" : "auth", {
          httpOnly: true,
          secure: config.studio.startsWith("https:"),
          sameSite: "lax",
          path: "/",
          maxAge: 600,
        });
        return reply({ step: recovery ? "recovery-sent" : "verify" });
      }
      default:
        return fail("Unknown request.");
    }
  } catch {
    return offline();
  }
}
