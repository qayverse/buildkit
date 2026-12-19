"use client";
import { useNotice } from "../../feedback";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  Users,
  ShieldCheck,
  Palette,
  Plug,
  Download,
  ArrowUpRight,
} from "lucide-react";
import { Brand } from "../../shared";
import { Button, Skeleton } from "../../controls";
import { Dropdown } from "../../dropdown";
import { preferencesChanged } from "../../account-preferences";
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
const icons = [Building2, Users, ShieldCheck, Palette, Plug, Download];
export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="lib">
          <Skeleton />
        </main>
      }
    >
      <Settings />
    </Suspense>
  );
}
function Settings() {
  const workspace = useSearchParams().get("workspace") ?? "",
    base = "/api/workspaces/" + workspace;
  const [data, setData] = useState<Bootstrap>(),
    [personal, setPersonal] = useState<Personal>(),
    [tab, select] = useState("Business"),
    [busy, wait] = useState(false),
    [notice, notify] = useState(""),
    [error, warn] = useState("");
  useNotice(notice);
  useEffect(() => {
    let active = true;
    if (!isId(workspace)) {
      return;
    }
    Promise.all([
      call<Bootstrap>(base + "/settings"),
      call<Personal>("/api/settings/account"),
    ])
      .then(([value, person]) => {
        if (active) {
          setData(value);
          setPersonal(person);
        }
      })
      .catch((e) => {
        if (active) warn(failure(e));
      });
    return () => {
      active = false;
    };
  }, [workspace, base]);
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
  if (!data || !personal)
    return (
      <main className="lib settings-page">
        <Brand />
        {error || !isId(workspace) ? (
          <div role="alert">
            <h1>Settings unavailable</h1>
            <p>
              {!isId(workspace)
                ? "Choose a workspace to open its settings."
                : error}
            </p>
            <Link href="/workspaces">Choose a workspace</Link>
            <Button onClick={() => location.reload()}>Retry</Button>
          </div>
        ) : (
          <Skeleton />
        )}
      </main>
    );
  const context = { base, workspace, data, busy, act };
  async function savePersonal() {
    if (!personal) return;
    const updated = await call<Personal>(
      "/api/settings/account",
      "PATCH",
      {
        displayName: personal.displayName || personal.email.split("@")[0],
        preferences: personal.preferences,
      },
      personal.revision,
    );
    setPersonal(updated);
    window.dispatchEvent(
      new CustomEvent(preferencesChanged, { detail: updated.preferences }),
    );
  }

  return (
    <main className="lib settings-page connected-settings">
      <div className="settings-top">
        <Brand />
        <Link href={"/workspaces?workspace=" + workspace}>
          Back to dashboard <ArrowUpRight size={16} />
        </Link>
      </div>
      <header className="lib-head">
        <div>
          <small>WORKSPACE SETTINGS</small>
          <h1>Business &amp; settings</h1>
          <p>Manage business details, members and account preferences.</p>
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
                  select(name);
                  warn("");
                  notify("");
                }}
              >
                {Icon && <Icon />}
                {name}
              </button>
            );
          })}
          <div className="settings-context">
            <small>CONNECTED WORKSPACE</small>
            <strong>{data.workspace.name}</strong>
            <span>Changes are saved securely to your workspace.</span>
          </div>
        </aside>
        <div className="settings-content" aria-busy={busy}>
          <div aria-live="polite" role="status">
            {busy ? "Saving or loading…" : notice}
          </div>
          {error && (
            <p className="settings-error" role="alert">
              {error}
            </p>
          )}
          {tab === "Business" && <Business {...context} />}
          {tab === "Team" && <Team {...context} />}
          {tab === "Personal" && (
            <form
              className="panel lib-card"
              onSubmit={(e) => {
                e.preventDefault();
                void act(savePersonal, "Personal profile saved.");
              }}
            >
              <small>MAKE YOURSELF AT HOME</small>
              <h2>Your profile</h2>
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
                <label>
                  Verified account email
                  <input readOnly value={personal.email} />
                </label>
                <p>Your email is managed by your sign-in provider.</p>
                <Button type="submit">Save personal profile</Button>
              </fieldset>
              <h3>Account security</h3>
              <Link href="/sign-in?step=forgot">Reset your password</Link>
              <span> · </span>
              <Link href="/account">Manage sign-in session</Link>
            </form>
          )}
          {tab === "Preferences" && (
            <section className="panel lib-card">
              <small>A WORKSPACE THAT FITS YOU</small>
              <h2>Preferences &amp; notifications</h2>
              <fieldset disabled={busy}>
                <div className="settings-fields">
                  <Dropdown
                    label="Language"
                    value={personal.preferences.language}
                    options={["en", "ur", "es", "nl", "ar"]}
                    onChange={(language) =>
                      setPersonal({
                        ...personal,
                        preferences: { ...personal.preferences, language },
                      })
                    }
                  />
                  <Dropdown
                    label="Appearance"
                    value={personal.preferences.appearance}
                    options={["light", "dark"]}
                    onChange={(appearance) =>
                      setPersonal({
                        ...personal,
                        preferences: { ...personal.preferences, appearance },
                      })
                    }
                  />
                </div>
                <p>
                  Appearance applies throughout Studio after saving. Arabic and
                  Urdu use a right-to-left layout; Studio text is currently
                  English. Published tool language is configured separately.
                </p>
                <Button
                  onClick={() => void act(savePersonal, "Preferences saved.")}
                >
                  Save preferences
                </Button>
              </fieldset>
              <Notifications {...context} />
            </section>
          )}
          {tab === "Integrations" && <Integrations {...context} />}
          {tab === "Data & security" && <DataControls {...context} />}
        </div>
      </div>
    </main>
  );
}
