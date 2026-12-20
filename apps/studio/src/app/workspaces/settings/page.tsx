"use client";
import { setRailWorkspace } from "../rail-state";
import { useWorkspaceRefresh } from "../refresh";
import { useNotice } from "../../feedback";
import { Suspense, useEffect, useState } from "react";
import { SignOut } from "../../account/account";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  Users,
  ShieldCheck,
  Palette,
  Plug,
  Download,
  Sun,
  Moon,
  Languages,
  Bell,
  UserRound,
} from "lucide-react";

import { Button, Loader } from "../../controls";

import { preferencesChanged, themeSaved } from "../../account-preferences";
import { isId } from "../../onboarding/store";
import { settingsApi as call, failure } from "./client";
import type { Bootstrap, Personal, Action } from "./types";
import { Business } from "./business";
import { Team, Integrations } from "./team-integrations";
import { Notifications, DataControls } from "./preferences-data";
import "../../library/library.css";
import "../../settings/settings.css";
import "./connected-settings.css";
const tabs = [
  "Business",
  "Team",
  "Personal",
  "Preferences",
  "Integrations",
  "Data & security",
];
const icons = [Building2, Users, UserRound, Palette, Plug, Download];
export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}
function Settings() {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const requested = params.get("tab")?.toLowerCase();
  const tab =
    tabs.find((name) => name.toLowerCase() === requested) ?? "Business";
  const workspace = params.get("workspace") ?? "",
    base = "/api/workspaces/" + workspace;
  const loadPersonal = isId(workspace) || tab === "Personal";
  const [data, setData] = useState<Bootstrap>(),
    [personal, setPersonal] = useState<Personal>(),
    [busy, wait] = useState(false),
    [notice, notify] = useState(""),
    [error, warn] = useState("");
  const [original, setOriginal] = useState<Personal>();
  const [accountError, setAccountError] = useState("");
  const [attempt, retry] = useState(0);
  useNotice(notice);
  const [fetchAttempt, retryFetch] = useState(0);
  const [sectionKey, refreshSection] = useState(0);
  useWorkspaceRefresh(() => {
    if (
      busy ||
      !window.confirm(
        "Refresh settings? Unsaved edits in this section will be lost.",
      )
    )
      return;
    warn("");
    retryFetch((n) => n + 1);
    retry((n) => n + 1);
    refreshSection((n) => n + 1);
  });
  useEffect(() => {
    if (!loadPersonal) return;
    let active = true;
    function syncTheme(event: Event) {
      const updated = (event as CustomEvent<Personal>).detail;
      setOriginal(updated);
      setPersonal((previous) =>
        previous ? { ...updated, displayName: previous.displayName } : updated,
      );
    }
    window.addEventListener(themeSaved, syncTheme);
    call<Personal>("/api/settings/account")
      .then((person) => {
        if (active) {
          setAccountError("");
          setPersonal((previous) =>
            previous && previous.revision > person.revision ? previous : person,
          );
          setOriginal((previous) =>
            previous && previous.revision > person.revision ? previous : person,
          );
        }
      })
      .catch((error) => {
        if (active) setAccountError(failure(error));
      });
    return () => {
      active = false;
      window.removeEventListener(themeSaved, syncTheme);
    };
  }, [workspace, attempt, loadPersonal]);
  useEffect(() => {
    let active = true;
    if (!isId(workspace)) {
      return;
    }
    call<Bootstrap>(base + "/settings")
      .then((value) => {
        if (active) {
          setData(value);
          setRailWorkspace(workspace, value.workspace.name);
        }
      })
      .catch((e) => {
        if (active) warn(failure(e));
      });
    return () => {
      active = false;
    };
  }, [workspace, base, fetchAttempt]);
  const act: Action = async (task, message = "Changes saved.") => {
    if (busy) return;
    wait(true);
    warn("");
    notify("");
    try {
      await task();
      notify(message);
    } catch (e) {
      warn(failure(e));
    } finally {
      wait(false);
    }
  };
  const profile = personal ? (
    <form
      className="panel lib-card settings-profile"
      onSubmit={(e) => {
        e.preventDefault();
        void act(savePersonal, "Personal profile saved.");
      }}
    >
      <h2>
        <UserRound size={19} />
        Your profile
      </h2>
      <fieldset disabled={busy}>
        <label>
          Display name
          <input
            required
            maxLength={80}
            value={personal.displayName}
            onChange={(e) =>
              setPersonal({ ...personal, displayName: e.target.value })
            }
          />
        </label>
        <div className="settings-identity">
          <ShieldCheck size={17} />
          <div>
            <strong>Verified email</strong>
            <p>{personal.email}</p>
          </div>
        </div>
        <Button type="submit">Save personal profile</Button>
      </fieldset>

      <h3>
        <ShieldCheck size={17} />
        Account security
      </h3>
      <div className="session-links">
        <Link href="/sign-in?step=forgot">Reset your password</Link>
        <SignOut />
      </div>
    </form>
  ) : null;
  if (!isId(workspace) && tab === "Personal") {
    return (
      <main className="lib settings-page connected-settings">
        <header className="lib-head">
          <h1>Personal settings</h1>
          <Link href="/workspaces">Open workspaces</Link>
        </header>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {profile ?? (
          <>
            {accountError ? (
              <div role="alert">
                {accountError}
                <Button onClick={() => retry((n) => n + 1)}>
                  Retry account
                </Button>
              </div>
            ) : (
              <Loader label="Loading profile" />
            )}
            <SignOut />
          </>
        )}
        <div className="session-links">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </div>
      </main>
    );
  }
  if (!data)
    return (
      <main className="lib settings-page">
        {error || !isId(workspace) ? (
          <div role="alert">
            <h1>Settings unavailable</h1>
            <p>
              {!isId(workspace)
                ? "Choose a workspace to open its settings."
                : error}
            </p>
            <Link href="/workspaces">Choose a workspace</Link>
            <Button
              onClick={() => {
                warn("");
                retryFetch((n) => n + 1);
              }}
            >
              Retry
            </Button>
          </div>
        ) : (
          <Loader label="Loading settings" />
        )}
      </main>
    );
  const context = { base, workspace, data, busy, act };
  async function savePersonal() {
    if (!personal || !original) return;
    const preferencesOnly = tab === "Preferences";
    const updated = await call<Personal>(
      "/api/settings/account",
      "PATCH",
      {
        displayName:
          (preferencesOnly ? original : personal).displayName ||
          personal.email.split("@")[0],
        preferences: preferencesOnly
          ? personal.preferences
          : original.preferences,
      },
      personal.revision,
    );
    setOriginal(updated);
    setPersonal(
      preferencesOnly
        ? { ...updated, displayName: personal.displayName }
        : { ...updated, preferences: personal.preferences },
    );
    window.dispatchEvent(
      new CustomEvent(preferencesChanged, { detail: updated.preferences }),
    );
  }

  return (
    <main className="lib settings-page connected-settings">
      <header className="settings-heading">
        <div>
          <h1>Settings</h1>
          <p>{data.workspace.name}</p>
        </div>
        <span className="settings-role">
          <ShieldCheck size={16} />
          {data.role} access
        </span>
      </header>
      <div className="settings-layout">
        <aside className="panel settings-nav" aria-label="Settings sections">
          {tabs.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={name}
                aria-current={tab === name ? "page" : undefined}
                disabled={busy}
                onClick={() => {
                  const query = new URLSearchParams(params.toString());
                  query.set("tab", name.toLowerCase());
                  router.replace(path + "?" + query.toString(), {
                    scroll: false,
                  });
                  warn("");
                  notify("");
                }}
              >
                {Icon && <Icon />}
                {name}
              </button>
            );
          })}
        </aside>
        <div key={sectionKey} className="settings-content" aria-busy={busy}>
          <div className="settings-status" role="status">
            {busy ? "Updating…" : notice}
          </div>
          {error && (
            <p className="settings-error" role="alert">
              {error}
            </p>
          )}
          {tab === "Business" && <Business {...context} />}
          {tab === "Team" && <Team {...context} />}
          {(tab === "Personal" || tab === "Preferences") &&
            !personal &&
            (accountError ? (
              <div role="alert">
                <p>{accountError}</p>
                <Button variant="outline" onClick={() => retry((n) => n + 1)}>
                  Retry account
                </Button>
              </div>
            ) : (
              <Loader label="Loading settings" />
            ))}
          {tab === "Personal" && personal && profile}
          {tab === "Preferences" && (
            <>
              {" "}
              {personal && (
                <section className="panel lib-card settings-display">
                  <h2>
                    <Palette size={19} />
                    Appearance
                  </h2>
                  <fieldset disabled={busy}>
                    <legend>Choose a theme for Studio</legend>
                    <div className="theme-options">
                      {(["light", "dark"] as const).map((mode) => {
                        const Icon = mode === "light" ? Sun : Moon;
                        return (
                          <label className="theme-choice" key={mode}>
                            <span
                              className={"theme-sample " + mode}
                              aria-hidden="true"
                            >
                              <i />
                              <i />
                              <i />
                            </span>
                            <span>
                              <Icon size={16} />
                              {mode === "light" ? "Light" : "Dark"}
                              <input
                                type="radio"
                                name="appearance"
                                value={mode}
                                checked={
                                  personal.preferences.appearance === mode
                                }
                                onChange={() =>
                                  setPersonal({
                                    ...personal,
                                    preferences: {
                                      ...personal.preferences,
                                      appearance: mode,
                                    },
                                  })
                                }
                              />
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <Button
                      disabled={
                        original?.preferences.appearance ===
                        personal.preferences.appearance
                      }
                      onClick={() =>
                        void act(savePersonal, "Preferences saved.")
                      }
                    >
                      Save preferences
                    </Button>
                  </fieldset>
                  <div
                    className="studio-language"
                    tabIndex={0}
                    aria-describedby="language-tip"
                  >
                    <Languages size={19} />
                    <div>
                      <strong>Studio language</strong>
                      <p>English</p>
                    </div>
                    <button type="button" disabled aria-label="Language">
                      Coming soon
                    </button>
                    <span role="tooltip" id="language-tip">
                      Language switching is coming soon to Studio and published
                      tools.
                    </span>
                  </div>
                </section>
              )}
              <section className="panel lib-card settings-alerts">
                <h2>
                  <Bell size={19} />
                  Email notifications
                </h2>
                <Notifications {...context} />
              </section>
            </>
          )}
          {tab === "Integrations" && <Integrations {...context} />}
          {tab === "Data & security" && <DataControls {...context} />}
        </div>
      </div>
    </main>
  );
}
