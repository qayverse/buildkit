"use client";
import { useFeedback } from "../../feedback";
import { WorkspaceAccess, type Access } from "../access";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Brand } from "../../shared";
import { Button, Overlay, Skeleton } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, Failure } from "../../onboarding/store";
import "../../library/library.css";
import "./leads.css";
type Lead = {
  id: string;
  name: string;
  contact: string;
  status: string;
  revision: number;
  quoteTotal: number;
  currency: string;
  createdAt: string;
  followUpAt: string | null;
  receiptCode: string | null;
  anonymizedAt: string | null;
  customerNote?: string | null;
  notes?: { id: string; body: string; createdAt: string }[];
  whatsappUrl?: string | null;
  inputs?: Record<string, unknown>;
};
type Count = {
  _count: { _all: number };
  eventType: string;
  source?: string;
  device?: string;
  country?: string;
};
type Report = {
  totals: Record<string, number>;
  conversion: number | null;
  abandoned: number;
  daily: { day: string; eventType: string; count: number }[];
  sources: Count[];
  devices: Count[];
  countries: Count[];
  geoNotice: string;
};
const statuses = ["new", "qualified", "contacted", "won", "archived"];
function message(error: unknown) {
  if (error instanceof Failure) {
    if (error.status === 409)
      return "A newer saved version exists. Reload this lead before applying your change.";
    if (error.status === 401)
      return "Your session expired. Sign in to continue.";
    if (error.status === 403)
      return "You need an appropriate workspace role for this action.";
    if (error.status === 404) return "This workspace or lead is unavailable.";
    if (error.status === 429)
      return "Too many changes. Wait a minute before retrying.";
    if (error.status === 503)
      return "Customer services are temporarily unavailable. Your saved data is preserved.";
    if (error.status === 400) return "Check the details and try again.";
  }
  return "Could not update customer data. Check your connection and retry.";
}

const money = (lead: Lead) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: lead.currency,
  }).format(lead.quoteTotal);
export default function LeadsPage() {
  return (
    <WorkspaceAccess>
      {(access) => <LeadsPageContent access={access} />}
    </WorkspaceAccess>
  );
}
function LeadsPageContent({ access }: { access: Access }) {
  return (
    <Suspense
      fallback={
        <main className="lib">
          <Skeleton />
        </main>
      }
    >
      <Inbox access={access} />
    </Suspense>
  );
}
function Inbox({ access }: { access: Access }) {
  const params = useSearchParams(),
    workspace = params.get("workspace") ?? "";
  const [tab, setTab] = useState(
    !access.editTools || params.get("view") === "analytics"
      ? "Analytics"
      : "Inbox",
  );
  const [items, setItems] = useState<Lead[]>(),
    [query, search] = useState(""),
    [status, filter] = useState("All"),
    [followUp, setFollowUp] = useState("all"),
    [cursors, paginate] = useState<string[]>([""]),
    [next, setNext] = useState<string | null>(null),
    [selected, select] = useState(""),
    [detail, setDetail] = useState<Lead>(),
    [error, warn] = useState(""),
    [refresh, reload] = useState(0),
    [busy, wait] = useState(false),
    [canExport, allowExport] = useState(false);
  useEffect(() => {
    if (!isId(workspace) || tab !== "Inbox") return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const queryParams = new URLSearchParams({ limit: "25", followUp });
        if (query.trim()) queryParams.set("q", query.trim());
        if (status !== "All") queryParams.set("status", status);
        if (cursors.at(-1)) queryParams.set("cursor", cursors.at(-1)!);
        const response = await api<{
          items: Lead[];
          nextCursor: string | null;
          permissions?: { canExport: boolean };
        }>("/" + workspace + "/leads?" + queryParams);
        if (active) {
          setItems(response.items);
          setNext(response.nextCursor);
          allowExport(response.permissions?.canExport ?? false);
          warn("");
        }
      } catch (error) {
        if (active) {
          setItems(undefined);
          warn(message(error));
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspace, tab, query, status, followUp, cursors, refresh]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    api<Lead>("/" + workspace + "/leads/" + selected)
      .then((value) => {
        if (active) setDetail(value);
      })
      .catch((error) => {
        if (active) warn(message(error));
      });
    return () => {
      active = false;
    };
  }, [selected, workspace]);
  async function download() {
    wait(true);
    warn("");
    try {
      const parameters = new URLSearchParams({ followUp });
      if (query.trim()) parameters.set("q", query.trim());
      if (status !== "All") parameters.set("status", status);
      const response = await fetch(
        "/api/workspaces/" + workspace + "/leads/export?" + parameters,
        { cache: "no-store", signal: AbortSignal.timeout(16000) },
      );
      if (!response.ok) throw new Failure(response.status);
      const blob = await response.blob(),
        url = URL.createObjectURL(blob),
        anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "buildkit-leads.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      warn(message(error));
    } finally {
      wait(false);
    }
  }
  return (
    <main className="lib crm-connected">
      <Brand />
      <nav>
        <Link href={"/workspaces?workspace=" + workspace}>
          Workspace dashboard
        </Link>
        <Link href={"/workspaces/tools?workspace=" + workspace}>
          Saved tools
        </Link>
      </nav>
      <header className="lib-head">
        <div>
          <small>Customer relationships</small>
          <h1>Turn interest into your next conversation.</h1>
          <p>
            A clear view of inquiries, follow-ups and the outcomes that matter.
          </p>
        </div>
        {tab === "Inbox" && canExport && (
          <Button disabled={busy} onClick={download}>
            Export filtered leads
          </Button>
        )}
      </header>
      {!access.editTools && (
        <p>
          Your role can view analytics. Customer inquiries and notifications
          require editing access.
        </p>
      )}
      <nav className="crm-tabs" aria-label="Customer workspace">
        {(access.editTools
          ? ["Inbox", "Analytics", "Notifications"]
          : ["Analytics"]
        ).map((value) => (
          <Button
            key={value}
            aria-pressed={tab === value}
            onClick={() => {
              setTab(value);
              warn("");
            }}
          >
            {value}
          </Button>
        ))}
      </nav>
      {!isId(workspace) && (
        <p role="alert">Choose a workspace to open its customer inbox.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {isId(workspace) && tab === "Inbox" && (
        <>
          <div className="lib-filters">
            <label>
              Search leads
              <input
                type="search"
                maxLength={120}
                placeholder="Name, contact or receipt"
                value={query}
                onChange={(event) => {
                  search(event.target.value);
                  paginate([""]);
                }}
              />
            </label>
            <Dropdown
              label="Lead status"
              value={status}
              options={["All", ...statuses]}
              onChange={(value) => {
                filter(value);
                paginate([""]);
              }}
            />
            <Dropdown
              label="Follow-up filter"
              value={followUp}
              options={["all", "overdue", "scheduled"]}
              onChange={(value) => {
                setFollowUp(value);
                paginate([""]);
              }}
            />
            <Button onClick={() => reload((value) => value + 1)}>
              Refresh inbox
            </Button>
          </div>
          <div className="crm-layout">
            <section className="panel crm-inbox" aria-label="Leads inbox">
              {!items && !error && <Skeleton />}
              {items?.length === 0 && (
                <div className="crm-empty">
                  <h2>A conversation starts with a useful result.</h2>
                  <p>
                    No inquiries match this view. Share a published tool or
                    adjust your filters.
                  </p>
                  <Link href={"/workspaces/tools?workspace=" + workspace}>
                    Open saved tools
                  </Link>
                </div>
              )}
              {!!items?.length && (
                <div className="crm-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Quote</th>
                        <th>Status</th>
                        <th>Follow-up</th>
                        <th>Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((lead) => (
                        <tr key={lead.id} data-selected={selected === lead.id}>
                          <td>
                            <Button
                              onClick={() => {
                                select(lead.id);
                                setDetail(undefined);
                              }}
                            >
                              {lead.name}
                            </Button>
                            <small>
                              {lead.contact || "Personal information removed"}
                            </small>
                          </td>
                          <td>
                            {money(lead)}
                            <small>{lead.receiptCode}</small>
                          </td>
                          <td>
                            <span className={"crm-status " + lead.status}>
                              {lead.status}
                            </span>
                          </td>
                          <td>
                            {lead.followUpAt
                              ? new Date(lead.followUpAt).toLocaleDateString()
                              : "Not scheduled"}
                          </td>
                          <td>
                            {new Date(lead.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <nav className="crm-pagination">
                <Button
                  disabled={cursors.length === 1}
                  onClick={() => paginate(cursors.slice(0, -1))}
                >
                  Previous
                </Button>
                <span>
                  Page {cursors.length}
                  {items ? " / " + items.length + " shown" : ""}
                </span>
                <Button
                  disabled={!next}
                  onClick={() => {
                    if (next) paginate([...cursors, next]);
                  }}
                >
                  Next
                </Button>
              </nav>
            </section>
            <aside>
              {detail ? (
                <LeadDetails
                  key={detail.id + ":" + detail.revision}
                  workspace={workspace}
                  lead={detail}
                  canErase={canExport}
                  changed={(value) => {
                    setDetail(value);
                    reload((previous) => previous + 1);
                  }}
                />
              ) : selected ? (
                <Skeleton />
              ) : (
                <section className="panel crm-empty">
                  <small>Your next step</small>
                  <h2>Make every inquiry count.</h2>
                  <p>
                    Select a customer to review their quote, capture context and
                    schedule a thoughtful follow-up.
                  </p>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
      {isId(workspace) && tab === "Analytics" && (
        <Analytics workspace={workspace} />
      )}
      {isId(workspace) && tab === "Notifications" && (
        <Notifications workspace={workspace} />
      )}
    </main>
  );
}
function LeadDetails({
  workspace,
  lead,
  canErase,
  changed,
}: {
  workspace: string;
  lead: Lead;
  canErase: boolean;
  changed: (lead: Lead) => void;
}) {
  const [status, setStatus] = useState(lead.status),
    [follow, setFollow] = useState(
      lead.followUpAt
        ? new Date(
            new Date(lead.followUpAt).getTime() -
              new Date(lead.followUpAt).getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : "",
    ),
    [note, setNote] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    path = "/" + workspace + "/leads/" + lead.id;
  async function load() {
    changed(await api<Lead>(path));
  }
  const { notify } = useFeedback();
  async function action(operation: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      await operation();
      notify("Lead updated.");
    } catch (error) {
      warn(message(error));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel crm-detail">
      <small>{lead.receiptCode ?? "Customer inquiry"}</small>
      <h2>{lead.name}</h2>
      <p>{lead.contact || "Personal information removed"}</p>
      <strong className="crm-amount">{money(lead)}</strong>
      {error && <p role="alert">{error}</p>}
      {lead.anonymizedAt && (
        <p>
          Customer information was permanently removed. Quote totals remain
          available for reporting.
        </p>
      )}
      <div className="lib-actions">
        {lead.whatsappUrl && (
          <a
            className="crm-link"
            href={lead.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Continue in WhatsApp
          </a>
        )}
        <Button disabled={busy} onClick={() => action(load)}>
          Reload saved lead
        </Button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void action(async () =>
            changed(
              await api<Lead>(
                path,
                "PATCH",
                {
                  status,
                  followUpAt: follow ? new Date(follow).toISOString() : null,
                },
                lead.revision,
              ),
            ),
          );
        }}
      >
        <Dropdown
          label="Customer status"
          value={status}
          options={statuses}
          onChange={setStatus}
        />
        <label>
          Follow-up date
          <input
            type="datetime-local"
            disabled={!!lead.anonymizedAt}
            value={follow}
            onChange={(event) => setFollow(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy || !!lead.anonymizedAt}>
          Save lead changes
        </Button>
      </form>
      {lead.customerNote && (
        <section>
          <h3>Customer message</h3>
          <p>{lead.customerNote}</p>
        </section>
      )}
      <details>
        <summary>Submitted answers</summary>
        <dl>
          {Object.entries(lead.inputs ?? {}).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <section>
        <h3>Private notes</h3>
        {!lead.notes?.length && (
          <p>Keep useful context for the next conversation.</p>
        )}
        {lead.notes?.map((value) => (
          <article className="crm-note" key={value.id}>
            <p>{value.body}</p>
            <small>{new Date(value.createdAt).toLocaleString()}</small>
          </article>
        ))}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void action(async () => {
              await api(path + "/notes", "POST", { body: note });
              setNote("");
              await load();
            });
          }}
        >
          <label>
            New private note
            <textarea
              rows={3}
              maxLength={4000}
              disabled={!!lead.anonymizedAt}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <Button
            type="submit"
            disabled={busy || !note.trim() || !!lead.anonymizedAt}
          >
            Add private note
          </Button>
        </form>
      </section>
      {canErase && !lead.anonymizedAt && (
        <Button disabled={busy} onClick={() => dialog.current?.showModal()}>
          Delete customer information
        </Button>
      )}
      <Overlay panel={dialog} title="Delete customer information">
        <h2>Remove personal information?</h2>
        <p>
          This permanently clears the customer name, contact, answers and
          private notes. Quote totals remain for reporting.
        </p>
        <Button disabled={busy} onClick={() => dialog.current?.close()}>
          Keep customer information
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            action(async () => {
              await api(path + "/personal-data", "DELETE", {}, lead.revision);
              dialog.current?.close();
              await load();
            })
          }
        >
          Permanently delete information
        </Button>
      </Overlay>
    </section>
  );
}
function Analytics({ workspace }: { workspace: string }) {
  const [days, setDays] = useState("30"),
    [report, setReport] = useState<Report>(),
    [error, warn] = useState("");
  useEffect(() => {
    let active = true;
    api<Report>("/" + workspace + "/analytics?days=" + days)
      .then((value) => {
        if (active) {
          setReport(value);
          warn("");
        }
      })
      .catch((error) => {
        if (active) warn(message(error));
      });
    return () => {
      active = false;
    };
  }, [workspace, days]);
  return (
    <section>
      <div className="heading">
        <div>
          <h2>Understand your customer journey.</h2>
          <p>
            Actual recorded events from published tools. Builder simulations are
            excluded.
          </p>
        </div>
        <Dropdown
          label="Reporting period"
          value={days}
          options={["7", "30", "90"]}
          onChange={setDays}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {!report && !error && <Skeleton />}
      {report && (
        <>
          <div className="crm-metrics">
            {[
              ["Views", report.totals.view ?? 0],
              ["Started", report.totals.start ?? 0],
              ["Quotes calculated", report.totals.calculate ?? 0],
              ["Submitted", report.totals.submit ?? 0],
            ].map(([label, value]) => (
              <article className="panel" key={label}>
                <small>{label}</small>
                <strong>
                  {new Intl.NumberFormat("en-US").format(Number(value))}
                </strong>
              </article>
            ))}
          </div>
          <p className="crm-conversion">
            {report.conversion === null
              ? "Conversion will appear after the first recorded start."
              : report.conversion.toFixed(1) +
                "% start-to-submission conversion"}{" "}
            / {report.abandoned} starts without a submission
          </p>
          <div className="lib-grid">
            <Breakdown
              title="Discovery sources"
              rows={report.sources}
              field="source"
            />
            <Breakdown
              title="Customer devices"
              rows={report.devices}
              field="device"
            />
            <Breakdown
              title="Countries"
              rows={report.countries}
              field="country"
            />
          </div>
          <p>{report.geoNotice}</p>
          <section className="panel crm-inbox">
            <h3>Daily activity / UTC</h3>
            {!report.daily.length ? (
              <p>
                Recorded activity will appear after customers use a published
                tool.
              </p>
            ) : (
              <div className="crm-table">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Event</th>
                      <th>Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.daily.map((row) => (
                      <tr key={row.day + row.eventType}>
                        <td>
                          {new Date(row.day).toLocaleDateString("en-US", {
                            timeZone: "UTC",
                          })}
                        </td>
                        <td>{row.eventType}</td>
                        <td>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
function Breakdown({
  title,
  rows,
  field,
}: {
  title: string;
  rows: Count[];
  field: "source" | "device" | "country";
}) {
  return (
    <section className="panel crm-detail">
      <h3>{title}</h3>
      {!rows.length && <p>No recorded activity in this period.</p>}
      {rows.map((row) => (
        <div className="crm-breakdown" key={String(row[field]) + row.eventType}>
          <span>
            {row[field] ?? "unknown"} / {row.eventType}
          </span>
          <strong>{row._count._all}</strong>
        </div>
      ))}
    </section>
  );
}
function Notifications({ workspace }: { workspace: string }) {
  const [preference, setPreference] = useState<{
      deliveryMode?: string;
      enabled: boolean;
      email: string | null;
    }>(),
    [deliveries, setDeliveries] = useState<
      {
        id: string;
        status: string;
        attempts: number;
        createdAt: string;
        errorCode: string | null;
      }[]
    >([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    api<{
      deliveryMode?: string;
      enabled: boolean;
      email: string | null;
      canViewDeliveries?: boolean;
    }>("/" + workspace + "/notifications/preferences")
      .then(async (settings) => {
        const history = settings.canViewDeliveries
          ? await api<{ items: typeof deliveries }>(
              "/" + workspace + "/notifications/deliveries",
            )
          : { items: [] };
        if (active) {
          setPreference(settings);
          setDeliveries(history.items);
          warn("");
        }
      })
      .catch((error) => {
        if (active) warn(message(error));
      });
    return () => {
      active = false;
    };
  }, [workspace, refresh]);
  return (
    <div className="lib-grid">
      <section className="panel crm-detail">
        <small>Stay in the loop</small>
        <h2>New inquiries, on your terms.</h2>
        <p>
          Opt in to lead emails for your signed-in address. Unsubscribing stops
          queued deliveries.
        </p>
        {error && <p role="alert">{error}</p>}
        {preference && (
          <>
            {preference.deliveryMode === "capture" && (
              <p>
                Local delivery is active. Notifications are saved to the local
                mailbox; no external email is sent.
              </p>
            )}
            <p>
              {preference.email ??
                "Your signed-in email will be used when you enable notifications."}
            </p>
            <label>
              <input
                type="checkbox"
                checked={preference.enabled}
                disabled={busy}
                onChange={async (event) => {
                  const enabled = event.target.checked;
                  const previous = preference;
                  setPreference({ ...preference, enabled });
                  wait(true);
                  warn("");
                  try {
                    setPreference(
                      await api(
                        "/" + workspace + "/notifications/preferences",
                        "PUT",
                        { enabled },
                      ),
                    );
                  } catch (error) {
                    setPreference(previous);
                    warn(message(error));
                  } finally {
                    wait(false);
                  }
                }}
              />
              Email me when a customer submits a quote
            </label>
            <p role="status">
              {busy
                ? "Saving notification preferences..."
                : preference.enabled
                  ? "Lead email notifications enabled"
                  : "Lead email notifications disabled"}
            </p>
          </>
        )}
      </section>
      <section className="panel crm-detail">
        <div className="heading">
          <h2>Delivery history</h2>
          <Button disabled={busy} onClick={() => reload((value) => value + 1)}>
            Refresh deliveries
          </Button>
        </div>
        {!deliveries.length && <p>No lead notifications have been queued.</p>}
        {deliveries.map((item) => (
          <article className="crm-note" key={item.id}>
            <strong>
              {item.status === "delivered" &&
              preference?.deliveryMode === "capture"
                ? "Captured locally"
                : item.status}
            </strong>
            <p>
              {item.attempts} delivery attempts /{" "}
              {new Date(item.createdAt).toLocaleString()}
            </p>
            {item.errorCode && (
              <p>
                Delivery needs attention. The worker retries temporary failures
                automatically.
              </p>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
