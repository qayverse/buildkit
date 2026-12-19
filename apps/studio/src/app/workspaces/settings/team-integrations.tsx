"use client";
import { Users, Send, Webhook, MailPlus } from "lucide-react";
import {
  Inbox,
  Globe,
  GlobeLock,
  Building2,
  UserCog,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useFeedback } from "../../feedback";
import { useEffect, useState } from "react";
import { Button, Skeleton } from "../../controls";
import { Dropdown } from "../../dropdown";
import { settingsApi as call, failure } from "./client";
import { type Context, stamp } from "./types";
const roles = ["admin", "editor", "analyst"];
type Member = {
  id: string;
  userId: string;
  role: string;
  revision: number;
  user: { displayName: string | null; email: string | null };
};
type Invite = {
  id: string;
  email: string;
  role: string;
  revision: number;
  status: string;
  deliveryStatus: string;
  expiresAt: string;
};
type TeamData = { members: Member[]; invitations: Invite[] };
export function Team({ base, data, busy, act }: Context) {
  const { confirm: ask } = useFeedback();
  const router = useRouter();
  const [team, setTeam] = useState<TeamData>(),
    [email, setEmail] = useState(""),
    [role, setRole] = useState("editor"),
    [link, setLink] = useState(""),
    [error, setError] = useState("");
  const allowed = data.permissions.manageTeam;
  async function load() {
    setTeam(await call<TeamData>(base + "/members"));
  }
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    call<TeamData>(base + "/members")
      .then((value) => {
        if (active) setTeam(value);
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [base, allowed]);
  return (
    <section className="panel lib-card team-settings">
      <h2>
        <Users size={20} />
        Team members
      </h2>
      <p>Invite colleagues and keep workspace ownership protected.</p>
      {!allowed ? (
        <p>Owners and admins manage team invitations and access.</p>
      ) : (
        <>
          {error && (
            <p role="alert">
              {error}
              <Button onClick={() => void act(load, "")}>Retry</Button>
            </p>
          )}
          <form
            className="settings-invite"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const value = await call<{ inviteUrl: string }>(
                  base + "/invitations",
                  "POST",
                  { email, role },
                );
                setLink(value.inviteUrl);
                setEmail("");
                await load();
              }, "Invitation created and queued for email delivery.");
            }}
          >
            <fieldset disabled={busy}>
              <h3>
                <MailPlus size={18} />
                Invite a teammate
              </h3>
              <div className="settings-fields">
                <label>
                  Invite email
                  <input
                    type="email"
                    placeholder="name@company.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={254}
                  />
                </label>
                <Dropdown
                  label="Invite role"
                  disabled={busy}
                  options={roles}
                  value={role}
                  onChange={setRole}
                />
              </div>
              <Button type="submit">
                <Send size={15} />
                Send invitation
              </Button>
            </fieldset>
          </form>
          {link && (
            <div className="settings-secret">
              <label>
                Invitation link
                <input readOnly value={link} />
              </label>
              <Button
                variant="outline"
                onClick={() =>
                  void act(
                    async () => navigator.clipboard.writeText(link),
                    "Invitation link copied.",
                  )
                }
              >
                Copy invitation link
              </Button>
              <p>
                Share only with the invited person. This link expires in seven
                days.
              </p>
            </div>
          )}
          {!team && !error && <Skeleton />}
          <h3>
            Active members <small>{team?.members.length}</small>
          </h3>
          {team?.members.map((member) => (
            <div className="settings-member" key={member.id}>
              <div>
                <span className="member-avatar" aria-hidden="true">
                  {(member.user.displayName || member.user.email || "M")
                    .slice(0, 1)
                    .toUpperCase()}
                </span>
                <strong>
                  {member.user.displayName ||
                    member.user.email ||
                    "Team member"}
                </strong>
                <small>
                  {member.user.email}
                  {member.userId === data.userId ? " · You" : ""}
                </small>
              </div>
              {member.role === "owner" &&
              (data.role !== "owner" ||
                team.members.filter((m) => m.role === "owner").length === 1) ? (
                <span className="owner-role">Owner</span>
              ) : (
                <>
                  <Dropdown
                    compact
                    disabled={busy}
                    label={"Role for " + (member.user.email ?? member.id)}
                    value={member.role}
                    options={
                      data.role === "owner"
                        ? ["owner", ...roles]
                        : member.role === "owner"
                          ? ["owner"]
                          : roles
                    }
                    onChange={(role) =>
                      void act(async () => {
                        await call(
                          base + "/members/" + member.id,
                          "PATCH",
                          { role },
                          member.revision,
                        );
                        if (member.userId === data.userId) {
                          location.reload();
                          return;
                        }
                        await load();
                      }, "Member role updated.")
                    }
                  />
                  <Button
                    variant="quiet"
                    disabled={
                      busy || (data.role !== "owner" && member.role === "owner")
                    }
                    onClick={async () => {
                      if (
                        !(await ask({
                          title: "Remove member?",
                          description:
                            "This person will lose workspace access. Their saved work will be preserved.",
                          label: "Remove member",
                          danger: true,
                        }))
                      )
                        return;
                      void act(async () => {
                        await call(
                          base + "/members/" + member.id,
                          "DELETE",
                          {},
                          member.revision,
                        );
                        if (member.userId === data.userId) {
                          router.push("/workspaces");
                          return;
                        }
                        await load();
                      }, "Member removed.");
                    }}
                  >
                    Remove member
                  </Button>
                </>
              )}
            </div>
          ))}
          <h3>Invitations</h3>
          {team && !team.invitations.length && (
            <p>No invitations yet. Add a colleague when you are ready.</p>
          )}
          {team?.invitations.map((item) => (
            <div className="settings-member" key={item.id}>
              <div>
                <strong>{item.email}</strong>
                <small>
                  {item.role} · {item.status} · Email {item.deliveryStatus}
                </small>
                <small>Expires {stamp(item.expiresAt)}</small>
              </div>
              {item.status !== "accepted" && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        const result = await call<{ inviteUrl: string }>(
                          base + "/invitations/" + item.id + "/resend",
                          "POST",
                          {},
                          item.revision,
                        );
                        setLink(result.inviteUrl);
                        await load();
                      }, "Fresh invitation queued. Previous links no longer work.")
                    }
                  >
                    Resend
                  </Button>
                  {["pending", "expired"].includes(item.status) && (
                    <Button
                      variant="quiet"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await call(
                            base + "/invitations/" + item.id,
                            "DELETE",
                            {},
                            item.revision,
                          );
                          await load();
                        }, "Invitation revoked.")
                      }
                    >
                      Revoke
                    </Button>
                  )}
                </>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
const updates: Record<string, { label: string; icon: LucideIcon }> = {
  "lead.captured": { label: "New lead received", icon: Inbox },
  "widget.published": { label: "Tool published", icon: Globe },
  "widget.unpublished": { label: "Tool taken offline", icon: GlobeLock },
  "profile.updated": { label: "Business profile updated", icon: Building2 },
  "team.member_changed": { label: "Team access changed", icon: UserCog },
  "team.invitation_accepted": { label: "Invitation accepted", icon: UserCheck },
};
const hookEvents = Object.keys(updates);
type Hook = {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  revision: number;
  secretHint: string;
};
type Delivery = {
  id: string;
  status: string;
  attempts: number;
  httpStatus: number | null;
  createdAt: string;
};
export function Integrations({ base, data, busy, act }: Context) {
  const { confirm: ask } = useFeedback();
  const [hooks, setHooks] = useState<Hook[]>(),
    [url, setUrl] = useState(""),
    [events, setEvents] = useState<string[]>(["lead.captured"]),
    [secret, setSecret] = useState(""),
    [deliveries, setDeliveries] = useState<Delivery[]>([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState("");
  const allowed = data.permissions.manageIntegrations;
  async function load() {
    setHooks((await call<{ items: Hook[] }>(base + "/webhooks")).items);
  }
  async function logs(id: string) {
    setSelected(id);
    setDeliveries(
      (
        await call<{ items: Delivery[] }>(
          base + "/webhooks/" + id + "/deliveries",
        )
      ).items,
    );
  }
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    call<{ items: Hook[] }>(base + "/webhooks")
      .then((value) => {
        if (active) setHooks(value.items);
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [base, allowed]);
  return (
    <section className="panel lib-card webhook-settings">
      <h2>
        <Webhook size={20} />
        Webhook integrations
      </h2>
      <p>
        Send updates to Slack or another HTTPS endpoint. Customer contact
        details are excluded.
      </p>
      {!allowed ? (
        <p>Ask an owner or admin to manage integrations.</p>
      ) : (
        <>
          {error && (
            <p role="alert">
              {error}
              <Button onClick={() => void act(load, "")}>Retry</Button>
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const value = await call<{ secret: string }>(
                  base + "/webhooks",
                  "POST",
                  { url, events, enabled: true },
                );
                setSecret(value.secret);
                setUrl("");
                await load();
              }, "Webhook connected. Copy the signing key before leaving this section.");
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Webhook URL
                <input
                  type="url"
                  required
                  maxLength={1000}
                  placeholder="https://hooks.slack.com/services/…"
                  autoComplete="off"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>
              <fieldset className="event-group">
                <legend>Which updates should we send?</legend>
                <div className="event-selection">
                  <span role="status">
                    {events.length
                      ? events.length + " of " + hookEvents.length + " selected"
                      : "Select at least one update"}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setEvents(
                        events.length === hookEvents.length ? [] : hookEvents,
                      )
                    }
                  >
                    {events.length === hookEvents.length
                      ? "Clear all"
                      : "Select all"}
                  </Button>
                </div>
                <div className="settings-events">
                  {Object.entries(updates).map(
                    ([event, { label, icon: Icon }]) => (
                      <label className="settings-check" key={event}>
                        <Icon size={18} aria-hidden="true" />
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={events.includes(event)}
                          onChange={(e) =>
                            setEvents((old) =>
                              e.target.checked
                                ? [...old, event]
                                : old.filter((v) => v !== event),
                            )
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
              </fieldset>
              <Button
                type="submit"
                disabled={!events.length || (hooks?.length ?? 0) >= 5 || busy}
              >
                Connect webhook
              </Button>
            </fieldset>
          </form>
          {secret && (
            <div className="settings-secret">
              <h3>Your signing key</h3>
              <p>
                Shown once. Save it securely. Verify HMAC-SHA256 over timestamp
                + dot + raw request body using X-BuildKit-Signature.
              </p>
              <input aria-label="Webhook signing key" value={secret} readOnly />
              <Button
                variant="outline"
                onClick={() =>
                  void act(
                    async () => navigator.clipboard.writeText(secret),
                    "Signing key copied.",
                  )
                }
              >
                Copy signing key
              </Button>
            </div>
          )}
          {!hooks && !error && <Skeleton />}
          <h3>
            Connected endpoints <small>{hooks?.length ?? 0} / 5</small>
          </h3>
          {hooks?.length === 0 && (
            <p className="settings-empty">No endpoints connected yet.</p>
          )}
          {hooks?.map((hook) => (
            <article className="settings-member" key={hook.id}>
              <div>
                <strong className="settings-url">
                  {hook.url.startsWith("https://hooks.slack.com/")
                    ? "Slack · Incoming webhook"
                    : hook.url}
                </strong>
                <small>
                  {hook.enabled ? "Active" : "Paused"} · Key ending{" "}
                  {hook.secretHint}
                </small>
                <small>
                  {hook.events
                    .map((key) => updates[key]?.label ?? "Other update")
                    .join(" · ")}
                </small>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await call(
                      base + "/webhooks/" + hook.id,
                      "PATCH",
                      {
                        url: hook.url,
                        events: hook.events,
                        enabled: !hook.enabled,
                      },
                      hook.revision,
                    );
                    await load();
                  }, "Endpoint updated.")
                }
              >
                {hook.enabled ? "Pause" : "Enable"}
              </Button>
              <Button
                variant="outline"
                disabled={busy || !hook.enabled}
                onClick={() =>
                  void act(async () => {
                    await call(
                      base + "/webhooks/" + hook.id + "/test",
                      "POST",
                      {},
                    );
                    await logs(hook.id);
                  }, "Test queued. Refresh delivery history to see the result.")
                }
              >
                Send test
              </Button>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={() => void act(() => logs(hook.id), "")}
              >
                Delivery history
              </Button>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={async () => {
                  if (
                    !(await ask({
                      title: "Rotate signing key?",
                      description:
                        "The current key will stop working. Update your receiving system with the new key.",
                      label: "Rotate key",
                    }))
                  )
                    return;
                  void act(async () => {
                    const value = await call<{ secret: string }>(
                      base + "/webhooks/" + hook.id + "/rotate",
                      "POST",
                      {},
                      hook.revision,
                    );
                    setSecret(value.secret);
                    await load();
                  }, "Signing key rotated.");
                }}
              >
                Rotate key
              </Button>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={async () => {
                  if (
                    !(await ask({
                      title: "Remove endpoint?",
                      description:
                        "This endpoint and its delivery history will be removed. This cannot be undone.",
                      label: "Remove endpoint",
                      danger: true,
                    }))
                  )
                    return;
                  void act(async () => {
                    await call(
                      base + "/webhooks/" + hook.id,
                      "DELETE",
                      {},
                      hook.revision,
                    );
                    await load();
                    setSelected("");
                    setDeliveries([]);
                  }, "Endpoint removed.");
                }}
              >
                Remove endpoint
              </Button>
            </article>
          ))}
          {selected && (
            <div>
              <h3>Delivery history</h3>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void act(() => logs(selected), "")}
              >
                Refresh deliveries
              </Button>
              {!deliveries.length && <p>No deliveries yet.</p>}
              {deliveries.map((item) => (
                <p key={item.id}>
                  {item.status} · {item.attempts}/5 attempts
                  {item.httpStatus ? " · HTTP " + item.httpStatus : ""} ·{" "}
                  {stamp(item.createdAt)}
                </p>
              ))}
            </div>
          )}
          <div className="settings-footnote">
            <p>
              If delivery fails, we try up to five times in total. Check
              delivery history for the latest result.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
