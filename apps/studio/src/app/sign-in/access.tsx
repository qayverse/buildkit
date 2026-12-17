"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Monitor,
  ShieldCheck,
  LockKeyhole,
  MailCheck,
} from "lucide-react";
import { Button, Field } from "../controls";

const screens = {
  login: ["Welcome back", "Sign in to your BuildKit workspace.", "Sign in"],
  signup: [
    "Create your account",
    "Use your work email to get started.",
    "Create account",
  ],
  forgot: [
    "Forgot your password?",
    "Enter your email to request a recovery code.",
    "Send recovery code",
  ],
  reset: [
    "Choose a new password",
    "If your account is eligible, a code will arrive by email. Use the most recent one.",
    "Reset password",
  ],
  verify: [
    "Verify your email",
    "Enter the code from your confirmation email to finish setting up your account.",
    "Verify email",
  ],
};
const messages = {
  failed: "Sign-in was cancelled or the link expired. Please try again.",
  out: "You’re signed out on this device.",
  local: "Browser session cleared. Remote sign-out could not be confirmed.",
  changed: "Password updated. Sign in with your new password.",
  warning: "Password updated. We couldn’t confirm sign-out on other devices.",
};
async function send(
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
  return response.json();
}
const retry = "Connection interrupted. Check your network and try again.";
function Account() {
  const [account, setAccount] = useState<{
    email: string;
    workspaces: string[];
  }>();
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, again] = useState(0);
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    let active = false;
    async function check() {
      if (active || document.hidden) return;
      active = true;
      try {
        const data = await send("session", {}, controller.signal);
        if (!controller.signal.aborted && !document.hidden) {
          setAccount(data.account);
          warn(data.message || "");
        }
      } catch {
        if (!controller.signal.aborted && !document.hidden) {
          setAccount(undefined);
          warn(retry);
        }
      } finally {
        active = false;
      }
    }
    function visibility() {
      if (document.hidden) setAccount(undefined);
      else void check();
    }
    void check();
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pageshow", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pageshow", check);
    };
  }, [attempt, busy]);
  return (
    <>
      <h1 id="sign-in-title">Your account</h1>
      {error ? (
        <>
          <p className="notice" role="alert">
            {error}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              warn("");
              again((n) => n + 1);
            }}
          >
            Try again
          </Button>
          <div className="auth-links">
            <a href="/sign-in">Back to sign in</a>
          </div>
        </>
      ) : account ? (
        <>
          <p>{account.email}</p>
          <h2>Active workspaces</h2>
          {account.workspaces.length ? (
            <ul>
              {account.workspaces.map((name, i) => (
                <li key={i}>{name}</li>
              ))}
            </ul>
          ) : (
            <p>No active workspace memberships yet.</p>
          )}
        </>
      ) : (
        <p role="status">Checking access…</p>
      )}
      {account && !error && (
        <Link className="primary" href="/workspaces">
          Open workspaces <ArrowRight />
        </Link>
      )}{" "}
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const result = await send("logout");
            if (result.step) {
              location.replace("/sign-in?step=" + result.step);
              return;
            }
            warn(result.message);
          } catch {
            warn(retry);
          }
          setBusy(false);
        }}
      >
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </>
  );
}
// Keep credential inputs disabled until React can handle submission.
const subscribe = () => () => {};
export function Access({
  start,
  enabled,
}: {
  start?: string;
  enabled: boolean;
}) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const initial =
    start && Object.hasOwn(screens, start)
      ? (start as keyof typeof screens)
      : "login";
  const [step, change] = useState(initial);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [error, warn] = useState("");
  const [note, notify] = useState(
    start && Object.hasOwn(messages, start)
      ? messages[start as keyof typeof messages]
      : "",
  );
  const title = useRef<HTMLHeadingElement>(null);
  const [heading, detail, label] = screens[step];
  const entry = step === "login" || step === "signup",
    code = step === "verify" || step === "reset",
    newPassword = step === "reset" || step === "signup";
  async function submit(action: string, fields: Record<string, string>) {
    if (busy || !enabled) return;
    setBusy(action);
    warn("");
    notify("");
    try {
      const result = await send(action, fields);
      if (result.message) warn(result.message);
      else if (result.redirect) {
        location.assign(result.redirect);
        return;
      } else if (result.step === "verify" || result.step === "reset") {
        change(result.step);
        history.replaceState(null, "", "/sign-in?step=" + result.step);
        if (action === "resend" || (action === "forgot" && step === "reset"))
          notify("If eligible, a new code will arrive shortly.");
        title.current?.focus();
      } else {
        location.replace("/sign-in?step=" + result.step);
        return;
      }
    } catch {
      warn(retry);
    }
    setBusy("");
  }
  return (
    <>
      <div className="auth-emblem">
        {code ? <MailCheck /> : <LockKeyhole />}
      </div>
      {enabled && start === "account" ? (
        <Account />
      ) : (
        <>
          <h1 id="sign-in-title" tabIndex={-1} ref={title}>
            {heading}
          </h1>
          <p>{detail}</p>
          {!enabled && (
            <div id="access-note">
              <ShieldCheck />
              Account access is not configured in this environment.
            </div>
          )}
          {note && (
            <p className="notice" role="status">
              {note}
            </p>
          )}
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {entry && enabled && (
            <>
              <Button
                variant="outline"
                disabled={!ready || !!busy}
                onClick={() => submit("google", {})}
              >
                <span className="google-mark" aria-hidden="true">
                  G
                </span>
                {busy === "google" ? "Connecting…" : "Continue with Google"}
              </Button>
              <div className="auth-divider">or use email</div>
            </>
          )}
          <form
            method="post"
            action="/auth"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const password = String(form.get("password") ?? "");
              if (newPassword && password !== form.get("repeat")) {
                warn("Passwords don’t match. Check both fields.");
                return;
              }
              const address = String(form.get("email") ?? "");
              setEmail(address);
              void submit(step, {
                email: address,
                password,
                token: String(form.get("token") ?? ""),
              });
            }}
          >
            <fieldset disabled={!ready || !enabled || !!busy} key={step}>
              <Field
                required
                label="Email address"
                type="email"
                name="email"
                autoComplete="email"
                maxLength={254}
                placeholder="you@company.com"
                defaultValue={email}
              />
              {code && (
                <Field
                  label="Email code"
                  name="token"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6,10}"
                  maxLength={10}
                />
              )}
              {(entry || newPassword) && (
                <Field
                  required
                  label={newPassword ? "New password" : "Password"}
                  type="password"
                  name="password"
                  autoComplete={
                    newPassword ? "new-password" : "current-password"
                  }
                  minLength={newPassword ? 12 : 1}
                  maxLength={128}
                  hint={newPassword ? "Use at least 12 characters." : undefined}
                />
              )}
              {newPassword && (
                <Field
                  required
                  label="Confirm password"
                  name="repeat"
                  type="password"
                  autoComplete="new-password"
                  maxLength={128}
                />
              )}
              <Button type="submit">
                {busy === step ? "Working…" : label}
                <ArrowRight />
              </Button>
              {code && (
                <Button
                  variant="quiet"
                  onClick={(event) => {
                    const form = event.currentTarget.form;
                    if (form)
                      void submit(step === "reset" ? "forgot" : "resend", {
                        email: String(new FormData(form).get("email") ?? ""),
                      });
                  }}
                >
                  Send another code
                </Button>
              )}
            </fieldset>
          </form>
          <div className="auth-links">
            {step === "login" ? (
              <>
                <a href="?step=forgot">Forgot password?</a>
                <a href="?step=signup">Create account</a>
                <a href="?step=verify">Verify email</a>
                {enabled && <a href="?step=account">Check session</a>}
              </>
            ) : (
              <a href="/sign-in">Back to sign in</a>
            )}
          </div>
        </>
      )}
      <Link className={enabled ? "local-entry" : "primary"} href="/">
        <Monitor />
        Continue to workspace
        <ArrowRight />
      </Link>
    </>
  );
}
