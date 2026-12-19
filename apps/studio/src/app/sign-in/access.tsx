"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { ArrowRight, ShieldCheck, LockKeyhole, MailCheck } from "lucide-react";
import { Button, Field } from "../controls";
import type { ChangeEvent } from "react";
import { PasswordField } from "./password-field";
import { validate, type Values, type Screen } from "./validation";
import { returnDestination, signupDestination } from "../auth/paths";

const screens = {
  login: ["Welcome back", "Sign in to your BuildKit workspace.", "Sign in"],
  signup: [
    "Create your account",
    "Use your email to get started.",
    "Create account",
  ],
  forgot: [
    "Forgot your password?",
    "Enter your email and we’ll send a password-reset link if your account is eligible.",
    "Send reset link",
  ],
  reset: [
    "Choose a new password",
    "Your reset link has been verified. Choose a new password below.",
    "Reset password",
  ],
  verify: [
    "Check your email",
    "Open the confirmation link in your email to activate your account. Use the latest link in this browser.",
    "Send confirmation link",
  ],
  "recovery-sent": [
    "Check your email",
    "If your account is eligible, a password-reset link will arrive shortly. Open the latest link in this browser to continue.",
    "Send reset link",
  ],
};
const messages = {
  "link-invalid":
    "This email link is invalid, expired or already used. Request a fresh confirmation or password-reset link.",
  "verify-first":
    "Confirm your signup email before requesting a password reset, then request a fresh reset link.",
  expired: "Session expired or access disabled. Please sign in again.",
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
  return { ...(await response.json()), status: response.status };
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
          if (data.status === 401) {
            location.replace("/sign-in?step=expired&returnTo=%2Faccount");
            return;
          }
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
const subscribe = () => () => {};
export function Access({
  start,
  enabled,
  returnTo = "/workspaces",
}: {
  start?: string;
  enabled: boolean;
  returnTo?: string;
}) {
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const initial: Screen =
    start && Object.hasOwn(screens, start) ? (start as Screen) : "login";
  const [step, change] = useState(initial);
  const [linkRequested, setLinkRequested] = useState(false);
  const [values, setValues] = useState<Values>({
    email: "",
    password: "",
    repeat: "",
  });
  const [touched, touch] = useState<Partial<Record<keyof Values, boolean>>>({});
  const [submitted, markSubmitted] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, warn] = useState("");
  const [googleHintHidden, hideGoogleHint] = useState(false);
  const [recovery, setRecovery] = useState<
    "checking" | "ready" | "invalid" | "unavailable"
  >("checking");
  const [checkAttempt, checkAgain] = useState(0);
  const [note, notify] = useState(
    start && Object.hasOwn(messages, start)
      ? messages[start as keyof typeof messages]
      : "",
  );
  const title = useRef<HTMLHeadingElement>(null);
  const [heading, detail, label] = screens[step];
  const entry = step === "login" || step === "signup";
  const holding = step === "verify" || step === "recovery-sent";
  const newPassword = step === "reset" || step === "signup";
  const errors = validate(values, step);
  useEffect(() => {
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
  }, []);
  const stepHref = (value: string) =>
    "/sign-in?" + new URLSearchParams({ step: value, returnTo });
  useEffect(() => {
    if (step !== "reset" || !enabled) return;
    const controller = new AbortController();
    void send("recovery-session", {}, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRecovery(
          result.recovery === true
            ? "ready"
            : result.status === 503
              ? "unavailable"
              : "invalid",
        );
        if (result.message) warn(result.message);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRecovery("unavailable");
          warn(retry);
        }
      });
    return () => controller.abort();
  }, [step, enabled, checkAttempt]);
  useEffect(() => {
    if (step !== "verify" || !enabled) return;
    const controller = new AbortController();
    let inFlight = false;
    async function check() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const result = await send("confirmation-status", {}, controller.signal);
        if (!controller.signal.aborted && result.confirmed === true)
          location.replace(signupDestination(returnTo));
      } catch {
        /* A passive focus check never discards the pending confirmation UI. */
      } finally {
        inFlight = false;
      }
    }
    void check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [step, enabled, returnTo]);
  function input(name: keyof Values) {
    return {
      name,
      value: values[name],
      error: submitted || touched[name] ? errors[name] : undefined,
      onBlur: () => touch((current) => ({ ...current, [name]: true })),
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [name]: value }));
        warn("");
      },
    };
  }
  async function submit(action: string) {
    if (busy || !enabled) return;
    setBusy(action);
    warn("");
    notify("");
    try {
      const result = await send(action, {
        email: values.email.trim(),
        password: values.password,
        returnTo,
      });
      if (result.message) warn(result.message);
      else if (result.redirect) {
        location.replace(returnDestination(result.redirect));
        return;
      } else if (result.step === "verify" || result.step === "recovery-sent") {
        setLinkRequested(true);
        change(result.step);
        markSubmitted(false);
        touch({});
        setValues((current) => ({ ...current, password: "", repeat: "" }));
        history.replaceState(null, "", stepHref(result.step));
        if (action === "resend" || (holding && action === "forgot"))
          notify("If eligible, a new email link will arrive shortly.");
        requestAnimationFrame(() => title.current?.focus());
      } else if (typeof result.step === "string") {
        location.replace(stepHref(result.step));
        return;
      } else warn(retry);
    } catch {
      warn(retry);
    }
    setBusy("");
  }
  if (step === "reset" && recovery !== "ready")
    return (
      <>
        <div className="auth-emblem">
          <MailCheck />
        </div>
        <h1 id="sign-in-title">
          {recovery === "checking"
            ? "Checking your reset link"
            : recovery === "unavailable"
              ? "We couldn’t verify your link"
              : "Reset link required"}
        </h1>
        <p
          className="auth-description"
          role={recovery === "checking" ? "status" : "alert"}
        >
          {!enabled
            ? "Account access is not configured in this environment."
            : recovery === "checking"
              ? "Please wait while we verify access."
              : error ||
                "Open a valid password-reset link from your inbox, or request a new one."}
        </p>
        {recovery === "unavailable" && (
          <Button
            onClick={() => {
              setRecovery("checking");
              checkAgain((value) => value + 1);
            }}
          >
            Try again
          </Button>
        )}
        <div className="auth-links">
          <a href="/sign-in?step=forgot">Request a new reset link</a>
          <a href="/sign-in">Back to sign in</a>
        </div>
      </>
    );
  return (
    <>
      <div className="auth-emblem">
        {holding || step === "reset" ? <MailCheck /> : <LockKeyhole />}
      </div>
      {enabled && start === "account" ? (
        <Account />
      ) : (
        <>
          <h1 id="sign-in-title" tabIndex={-1} ref={title}>
            {heading}
          </h1>
          <p className="auth-description">{detail}</p>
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
          {entry && (
            <>
              <span
                className="bk-tip auth-google"
                tabIndex={0}
                role="group"
                aria-label="Google sign-in availability"
                aria-describedby="google-availability"
                onFocus={() => hideGoogleHint(false)}
                onMouseEnter={() => hideGoogleHint(false)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") hideGoogleHint(true);
                }}
              >
                <Button
                  variant="outline"
                  disabled
                  aria-describedby="google-availability"
                >
                  <span className="google-mark" aria-hidden="true">
                    G
                  </span>
                  Continue with Google
                </Button>
                <span
                  id="google-availability"
                  role="tooltip"
                  hidden={googleHintHidden}
                >
                  Coming in V2
                </span>
              </span>
              <div className="auth-divider">or use email</div>
            </>
          )}
          <form
            noValidate
            method="post"
            action="/auth"
            aria-busy={!!busy}
            onSubmit={(event) => {
              event.preventDefault();
              markSubmitted(true);
              const invalid = Object.keys(errors)[0];
              if (invalid) {
                const field = event.currentTarget.elements.namedItem(invalid);
                if (field instanceof HTMLElement) field.focus();
                return;
              }
              void submit(
                step === "verify"
                  ? "resend"
                  : step === "recovery-sent"
                    ? "forgot"
                    : step,
              );
            }}
          >
            <fieldset disabled={!ready || !enabled || !!busy} key={step}>
              {step !== "reset" && (!holding || !linkRequested) && (
                <Field
                  {...input("email")}
                  required
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  placeholder="you@company.com"
                />
              )}
              {holding && linkRequested && (
                <p className="auth-email-summary">{values.email}</p>
              )}
              {(entry || newPassword) && (
                <PasswordField
                  {...input("password")}
                  required
                  label={newPassword ? "New password" : "Password"}
                  autoComplete={
                    newPassword ? "new-password" : "current-password"
                  }
                  minLength={newPassword ? 12 : 1}
                  maxLength={128}
                  hint={
                    newPassword
                      ? "Use 12–128 characters. A passphrase works well."
                      : undefined
                  }
                />
              )}
              {newPassword && (
                <PasswordField
                  {...input("repeat")}
                  required
                  label="Confirm password"
                  autoComplete="new-password"
                  maxLength={128}
                />
              )}
              <Button type="submit">
                {busy
                  ? "Please wait…"
                  : holding && linkRequested
                    ? "Send another link"
                    : label}
                {!holding && <ArrowRight />}
              </Button>
            </fieldset>
          </form>
          {holding && (
            <p className="auth-inbox-help">
              Check your spam folder too. Links are single-use; request a fresh
              link if the latest one has expired.
            </p>
          )}
          <div className="auth-links">
            {step === "login" ? (
              <>
                <a href={stepHref("forgot")}>Forgot password?</a>
                <a href={stepHref("signup")}>Create account</a>
                <a href={stepHref("verify")}>Resend confirmation</a>
              </>
            ) : (
              <>
                <a href={stepHref("login")}>Back to sign in</a>
                {holding && (
                  <a href={stepHref(step === "verify" ? "signup" : "forgot")}>
                    Use a different email
                  </a>
                )}
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
