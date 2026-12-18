"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Building2,
  Users,
  Palette,
  ShieldCheck,
  Plug,
  Download,
  Save,
} from "lucide-react";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { Overlay } from "../controls";
import { currencies, countries, zones } from "../onboarding/discovery";
import type { Workspace } from "../model";
import {
  initialConfiguration,
  validateConfiguration,
  changeMember,
  type Configuration,
  type Role,
} from "./configuration";
import "../library/library.css";
import "./settings.css";

const tabs = [
  "Business",
  "Team",
  "Personal",
  "Preferences",
  "Integrations",
  "Data & security",
];
export default function Settings() {
  const { data, save, error, fallback } = useWorkspace();
  if (!data || error) return fallback;
  return <Editor data={data} save={save} />;
}
function Editor({
  data,
  save,
}: {
  data: Workspace;
  save: (next: Workspace) => boolean;
}) {
  const [configuration, set] = useState<Configuration>(
    () => data.configuration ?? initialConfiguration(data.business),
  );
  const [tab, select] = useState("Business");
  const [message, notify] = useState("");
  const [invite, email] = useState("");
  const [inviteRole, role] = useState("editor");
  const [confirmation, confirm] = useState("");
  const [removal, remove] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  function edit(change: Partial<Configuration>) {
    set({ ...configuration, ...change });
    notify("Unsaved changes");
  }
  function commit(next: Configuration, action: string) {
    const problem = validateConfiguration(next);
    if (problem) {
      notify(problem);
      return;
    }
    const logged = {
      ...next,
      activity: [
        { id: crypto.randomUUID(), at: new Date().toISOString(), action },
        ...next.activity,
      ].slice(0, 100),
    };
    if (save({ ...data, business: next.legalName, configuration: logged })) {
      set(logged);
      notify("Settings saved on this device.");
    }
  }
  function text(
    key: keyof Configuration,
    label: string,
    type = "text",
    maxLength = 200,
  ) {
    return (
      <label>
        {label}
        <input
          type={type}
          maxLength={maxLength}
          value={String(configuration[key])}
          onChange={(event) => edit({ [key]: event.target.value })}
        />
      </label>
    );
  }
  function exportData() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ ...data, configuration }, null, 2)], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "buildkit-workspace.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Workspace export downloaded.");
  }
  return (
    <main
      className={
        "lib settings-page " +
        (configuration.appearance === "dark" ? "settings-dark" : "")
      }
      lang={configuration.language}
      dir={["ar", "ur"].includes(configuration.language) ? "rtl" : "ltr"}
    >
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/workspaces">Switch workspace</Link>
        <Link href="/billing">Plans &amp; billing</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Workspace control center</small>
          <h1>Business & settings</h1>
          <p>Manage your business details, people and preferences.</p>
        </div>
        <button
          className="primary"
          onClick={() => commit(configuration, "Updated workspace settings")}
        >
          <Save />
          Save changes
        </button>
      </div>
      <div className="settings-layout">
        <aside className="panel settings-nav">
          {tabs.map((name, index) => {
            const Icon = [
              Building2,
              Users,
              ShieldCheck,
              Palette,
              Plug,
              Download,
            ][index];
            return (
              <button
                key={name}
                aria-current={tab === name ? "page" : undefined}
                onClick={() => select(name)}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </aside>
        <div>
          <p role="status">{message}</p>
          {tab === "Business" && (
            <section className="panel lib-card">
              <h2>Business profile</h2>
              <div className="settings-fields">
                {text("legalName", "Business name", "text", 80)}
                {text("email", "Business email", "email")}
                {text("phone", "Business phone", "tel")}
                {text("address", "Business address")}
                <Dropdown
                  label="Country"
                  value={configuration.country}
                  options={countries}
                  onChange={(country) => edit({ country })}
                />
                <Dropdown
                  label="Currency"
                  value={configuration.currency}
                  options={currencies}
                  onChange={(currency) => edit({ currency })}
                />
                <Dropdown
                  label="Timezone"
                  value={configuration.timezone}
                  options={zones}
                  onChange={(timezone) => edit({ timezone })}
                />
                {text("tax", "Tax percentage", "text", 5)}
              </div>
              <p>
                Currency and tax changes apply to your profile. Review each tool
                before changing its prices.
              </p>
              <h3>Brand identity</h3>
              {configuration.logo && (
                <Image
                  src={configuration.logo}
                  width={80}
                  height={80}
                  unoptimized
                  alt="Business logo"
                />
              )}
              <label>
                Upload logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (
                      !/^image\/(png|jpeg|webp)$/.test(file.type) ||
                      file.size > 150000
                    ) {
                      notify("Choose a PNG, JPEG or WebP under 150 KB.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => edit({ logo: String(reader.result) });
                    reader.onerror = () => notify("Couldn’t read this logo.");
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <button onClick={() => edit({ logo: "" })}>Remove logo</button>
              {text("color", "Brand color", "color")}
              <label>
                Reusable business facts
                <textarea
                  maxLength={4000}
                  value={configuration.facts}
                  onChange={(event) => edit({ facts: event.target.value })}
                />
              </label>
            </section>
          )}
          {tab === "Team" && (
            <>
              <section className="panel lib-card">
                <h2>Team members</h2>
                <p>
                  Changes are saved locally. Invitations will be sent when your
                  team service is connected.
                </p>
                {configuration.members.map((member) => (
                  <article className="settings-member" key={member.id}>
                    <div>
                      <strong>{member.name || member.email}</strong>
                      <small>
                        {member.email || "Local owner"} · {member.state}
                      </small>
                    </div>
                    <Dropdown
                      label={"Role for " + (member.email || member.name)}
                      value={member.role}
                      options={["owner", "admin", "editor", "viewer"]}
                      onChange={(value) => {
                        try {
                          commit(
                            {
                              ...configuration,
                              members: changeMember(
                                configuration.members,
                                member.id,
                                value as Role,
                              ),
                            },
                            "Changed member role",
                          );
                        } catch (error) {
                          notify(
                            error instanceof Error
                              ? error.message
                              : "Couldn’t change role.",
                          );
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        remove(member.id);
                        dialog.current?.showModal();
                      }}
                    >
                      Remove
                    </button>
                  </article>
                ))}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (
                      configuration.members.some(
                        (member) =>
                          member.email.toLowerCase() ===
                          invite.trim().toLowerCase(),
                      )
                    ) {
                      notify("This email already belongs to the team.");
                      return;
                    }
                    if (configuration.members.length >= 50) {
                      notify("The local team limit is 50 members.");
                      return;
                    }
                    commit(
                      {
                        ...configuration,
                        members: [
                          ...configuration.members,
                          {
                            id: crypto.randomUUID(),
                            email: invite.trim(),
                            name: "",
                            role: inviteRole as Role,
                            state: "invited",
                          },
                        ],
                      },
                      "Prepared team invitation",
                    );
                    email("");
                  }}
                >
                  <h3>Prepare invitation</h3>
                  <label>
                    Invite email
                    <input
                      required
                      type="email"
                      maxLength={254}
                      value={invite}
                      onChange={(event) => email(event.target.value)}
                    />
                  </label>
                  <Dropdown
                    label="Invitation role"
                    value={inviteRole}
                    options={["admin", "editor", "viewer"]}
                    onChange={role}
                  />
                  <button className="secondary">Prepare invitation</button>
                </form>
              </section>
              <section className="panel lib-card">
                <h2>Workspace activity</h2>
                {configuration.activity.length ? (
                  <ul>
                    {configuration.activity.map((entry) => (
                      <li key={entry.id}>
                        {entry.action} · {new Date(entry.at).toLocaleString()}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>Activity appears after a saved change.</p>
                )}
              </section>
            </>
          )}
          {tab === "Personal" && (
            <section className="panel lib-card">
              <h2>Personal profile</h2>
              {text("personalName", "Display name", "text", 80)}
              {text("personalEmail", "Personal email", "email")}
              <Link href="/sign-in?step=forgot">
                Change password through account recovery
              </Link>
              <Link href="/sign-in?step=account">Manage account session</Link>
            </section>
          )}
          {tab === "Preferences" && (
            <section className="panel lib-card">
              <h2>Preferences</h2>
              <Dropdown
                label="Language"
                value={configuration.language}
                options={["en", "ur", "es", "nl", "ar"]}
                onChange={(language) => edit({ language })}
              />
              <Dropdown
                label="Appearance"
                value={configuration.appearance}
                options={["light", "dark"]}
                onChange={(appearance) => edit({ appearance })}
              />
              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={configuration.notifications}
                  onChange={(event) =>
                    edit({ notifications: event.target.checked })
                  }
                />
                Email notifications
              </label>
              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={configuration.digest}
                  onChange={(event) => edit({ digest: event.target.checked })}
                />
                Weekly activity digest
              </label>
              <p>Delivery begins after notification services are connected.</p>
            </section>
          )}
          {tab === "Integrations" && (
            <section className="panel lib-card">
              <h2>Integration configuration</h2>
              {text("whatsapp", "WhatsApp number", "tel")}
              {text("sender", "Email sender address", "email")}
              {text("webhook", "Webhook URL", "url")}
              <p>
                Save connection details for later setup. Connection verification
                and webhook signing keys are managed by the integration service.
              </p>
            </section>
          )}
          {tab === "Data & security" && (
            <section className="panel lib-card">
              <h2>Data controls</h2>
              <p>
                Export your local workspace before requesting account changes.
              </p>
              <button className="secondary" onClick={exportData}>
                Export workspace data
              </button>
              <h3>Delete account</h3>
              <p>
                Account deletion requires the account service. Type DELETE to
                prepare a deletion request.
              </p>
              <label>
                Confirmation
                <input
                  value={confirmation}
                  onChange={(event) => confirm(event.target.value)}
                />
              </label>
              <button
                disabled={confirmation !== "DELETE"}
                onClick={() =>
                  notify(
                    "Account deletion is awaiting connection. Your request has not been submitted.",
                  )
                }
              >
                Request account deletion
              </button>
            </section>
          )}
        </div>
      </div>
      <Overlay panel={dialog} title="remove member">
        <h2>Remove team member?</h2>
        <p>The member will be removed from this local team configuration.</p>
        <button onClick={() => dialog.current?.close()}>Cancel</button>
        <button
          onClick={() => {
            try {
              commit(
                {
                  ...configuration,
                  members: changeMember(configuration.members, removal!),
                },
                "Removed team member",
              );
              dialog.current?.close();
            } catch (error) {
              notify(
                error instanceof Error
                  ? error.message
                  : "Couldn’t remove member.",
              );
              dialog.current?.close();
            }
          }}
        >
          Confirm removal
        </button>
      </Overlay>
    </main>
  );
}
