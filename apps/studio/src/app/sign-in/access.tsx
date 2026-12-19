"use client";
import Link from "next/link";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { ArrowRight, ShieldCheck, LockKeyhole, MailCheck } from "lucide-react";
import { Button, Field } from "../controls";
import type { ChangeEvent } from "react";
import { PasswordField } from "./password-field";
import { validate, type Values, type Screen } from "./validation";
import { returnDestination } from "../auth/paths";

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
// Native submission stays disabled until the client can validate and handle it.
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
  const [values, setValues] = useState<Values>({
    email: "",
    password: "",
    repeat: "",
    token: "",
  });
  const [touched, touch] = useState<Partial<Record<keyof Values, boolean>>>({});
  const [submitted, markSubmitted] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, warn] = useState("");
  const [googleHintHidden, hideGoogleHint] = useState(false);
  const [note, notify] = useState(
    start && Object.hasOwn(messages, start)
      ? messages[start as keyof typeof messages]
      : "",
  );
  const title = useRef<HTMLHeadingElement>(null);
  const [heading, detail, label] = screens[step];
  const entry = step === "login" || step === "signup";
  const code = step === "verify" || step === "reset";
  const newPassword = step === "reset" || step === "signup";
  const errors = validate(values, step);
  const stepHref = (value: string) =>
    "/sign-in?" + new URLSearchParams({ step: value, returnTo });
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
  async function submit(action: string, fields: Record<string, string>) {
    if (busy || !enabled) return;
    setBusy(action);
    warn("");
    notify("");
    try {
      const result = await send(action, { ...fields, returnTo });
      if (result.message) warn(result.message);
      else if (result.redirect) {
        location.replace(returnDestination(result.redirect));
        return;
      } else if (result.step === "verify" || result.step === "reset") {
        change(result.step);
        markSubmitted(false);
        touch({});
        setValues((current) => ({
          ...current,
          password: "",
          repeat: "",
          token: "",
        }));
        history.replaceState(null, "", stepHref(result.step));
        if (action === "resend" || action === "forgot")
          notify("If eligible, a new code will arrive shortly.");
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
                {!googleHintHidden && (
                  <span id="google-availability" role="tooltip">
                    Coming in V2
                  </span>
                )}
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
              void submit(step, {
                email: values.email.trim(),
                password: values.password,
                token: values.token,
              });
            }}
          >
            <fieldset disabled={!ready || !enabled || !!busy} key={step}>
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
              {code && (
                <Field
                  {...input("token")}
                  label="Email code"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6,10}"
                  maxLength={10}
                  placeholder="Enter your email code"
                />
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
                {busy === step ? "Working…" : label}
                <ArrowRight />
              </Button>
              {code && (
                <Button
                  variant="quiet"
                  onClick={() => {
                    touch((current) => ({ ...current, email: true }));
                    if (!errors.email)
                      void submit(step === "reset" ? "forgot" : "resend", {
                        email: values.email.trim(),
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
                <a href={stepHref("forgot")}>Forgot password?</a>
                <a href={stepHref("signup")}>Create account</a>
                <a href={stepHref("verify")}>Verify email</a>
              </>
            ) : (
              <a href={stepHref("login")}>Back to sign in</a>
            )}
          </div>
        </>
      )}
    </>
  );
}
