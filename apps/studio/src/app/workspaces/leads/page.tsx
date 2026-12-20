"use client";
import { useWorkspaceRefresh } from "../refresh";
import { useFeedback } from "../../feedback";
import { WorkspaceAccess, type Access } from "../access";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Overlay,
  Skeleton,
  Loader,
  FetchError,
  SectionSwitch,
} from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, Failure } from "../../onboarding/store";
import "../../library/library.css";
import "./leads.css";
type Tool = { id: string; name: string; status: string };
type ToolCounts = Record<string, Record<string, number>>;
type Lead = {
  outcome?: string | null;
  versionNumber?: number | null;
  answerLabels?: Record<string, string>;
  breakdown?: { label: string; amount: number }[];
  widgetId: string;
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
  displayAnswers?: Record<string, string>;
};
type Count = {
  _count: { _all: number };
  eventType: string;
  source?: string;
  device?: string;
  country?: string;
};
type Report = {
  byTool?: ToolCounts;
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
    <Suspense fallback={null}>
      <Inbox access={access} />
    </Suspense>
  );
}
function Inbox({ access }: { access: Access }) {
  const params = useSearchParams();
  return (
    <WorkspaceInbox
      key={params.get("workspace") + ":" + (params.get("lead") ?? "")}
      access={access}
    />
  );
}
function WorkspaceInbox({ access }: { access: Access }) {
  const params = useSearchParams(),
    workspace = params.get("workspace") ?? "";
  const view = params.get("view")?.toLowerCase();
  const tab =
    !access.editTools || view === "analytics"
      ? "Analytics"
      : view === "notifications"
        ? "Notifications"
        : "Inbox";
  const [toolId, setToolId] = useState("");
  const [tools, setTools] = useState<Tool[]>();
  const [toolError, setToolError] = useState("");
  const [attempt, retryTools] = useState(0);
  useEffect(() => {
    if (!isId(workspace)) return;
    const controller = new AbortController();
    async function loadTools() {
      async function readDirectory(legacy: boolean) {
        const rows: Tool[] = [];
        const cursors = new Set<string>();
        let cursor: string | null = null;
        do {
          const query = new URLSearchParams();
          if (legacy) query.set("limit", "100");
          if (cursor) query.set("cursor", cursor);
          const path =
            "/" +
            workspace +
            (legacy ? "/widgets" : "/analytics/tools") +
            (query.size ? "?" + query : "");
          const page: { items: Tool[]; nextCursor: string | null } = await api(
            path,
            "GET",
            undefined,
            undefined,
            controller.signal,
          );
          for (const { id, name, status } of page.items)
            rows.push({ id, name, status });
          cursor = page.nextCursor;
          if (cursor && cursors.has(cursor))
            throw new Error("Invalid tool cursor");
          if (cursor) cursors.add(cursor);
        } while (cursor && !controller.signal.aborted);
        return rows;
      }
      let rows: Tool[];
      try {
        rows = await readDirectory(false);
      } catch (error) {
        if (
          controller.signal.aborted ||
          !(error instanceof Failure) ||
          ![404, 405, 500, 502, 503].includes(error.status)
        )
          throw error;
        // Previous API deployments expose the workspace widget list only.
        rows = await readDirectory(true);
      }
      const names = new Set<string>(),
        duplicates = new Set<string>();
      for (const item of rows) {
        if (names.has(item.name)) duplicates.add(item.name);
        names.add(item.name);
      }
      if (!controller.signal.aborted) setToolError("");
      if (!controller.signal.aborted)
        setTools(
          rows
            .map((item) => ({
              ...item,
              name:
                item.name +
                (duplicates.has(item.name) ? " · " + item.id.slice(0, 8) : "") +
                (item.status === "deleted"
                  ? " (deleted)"
                  : item.status === "archived"
                    ? " (archived)"
                    : ""),
            }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
    }
    void loadTools().catch((failure) => {
      if (!controller.signal.aborted)
        setToolError("Tool names could not load. " + message(failure));
    });
    return () => controller.abort();
  }, [workspace, attempt]);
  const toolNames = new Map(tools?.map((t) => [t.id, t.name] as const));
  const toolName = (id: string) =>
    toolNames.get(id) ?? "Tool · " + id.slice(0, 8);
  function chooseTool(id: string) {
    if (id === toolId) return;
    setToolId(id);
    setItems(undefined);
    setNext(null);
    paginate([""]);
    select("");
    setDetail(undefined);
    setDetailError("");
    warn("");
  }
  const [detailError, setDetailError] = useState("");
  const [items, setItems] = useState<Lead[]>(),
    [query, search] = useState(""),
    [status, filter] = useState("All"),
    [followUp, setFollowUp] = useState("all"),
    [cursors, paginate] = useState<string[]>([""]),
    [next, setNext] = useState<string | null>(null),
    [selected, select] = useState(() => {
      const id = params.get("lead") ?? "";
      return isId(id) ? id : "";
    }),
    [detail, setDetail] = useState<Lead>(),
    [error, warn] = useState(""),
    [refresh, reload] = useState(0),
    [busy, wait] = useState(false),
    [canExport, allowExport] = useState(false);
  useWorkspaceRefresh(() => {
    if (tab !== "Notifications") retryTools((n) => n + 1);
    if (tab === "Inbox") reload((n) => n + 1);
  });

  useEffect(() => {
    if (!isId(workspace) || tab !== "Inbox") return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const queryParams = new URLSearchParams({ limit: "25", followUp });
          if (toolId) queryParams.set("widgetId", toolId);
          if (query.trim()) queryParams.set("q", query.trim());
          if (status !== "All") queryParams.set("status", status);
          if (cursors.at(-1)) queryParams.set("cursor", cursors.at(-1)!);
          const response = await api<{
            items: Lead[];
            nextCursor: string | null;
            permissions?: { canExport: boolean };
          }>(
            "/" + workspace + "/leads?" + queryParams,
            "GET",
            undefined,
            undefined,
            controller.signal,
          );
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
      },
      query.trim() ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [workspace, tab, toolId, query, status, followUp, cursors, refresh]);
  useEffect(() => {
    if (!selected || tab !== "Inbox") return;
    setDetailError("");
    let active = true;
    api<Lead>("/" + workspace + "/leads/" + selected)
      .then((value) => {
        if (active) setDetail(value);
      })
      .catch((error) => {
        if (active) setDetailError(message(error));
      });
    return () => {
      active = false;
    };
  }, [selected, workspace, tab]);
  async function download() {
    wait(true);
    warn("");
    try {
      const parameters = new URLSearchParams({ followUp });
      if (toolId) parameters.set("widgetId", toolId);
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
      <header className="lib-head">
        <div>
          <small>Customer relationships</small>
          <h1>{tab === "Inbox" ? "Leads" : "Lead " + tab.toLowerCase()}</h1>
          <p>
            {tab === "Inbox"
              ? "Review quote requests, track outcomes and plan your next follow-up."
              : tab === "Analytics"
                ? "See how visitors move from estimates to inquiries."
                : "Manage new inquiry alerts for your account."}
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
      <div className="lead-toolbar">
        {access.editTools && (
          <SectionSwitch
            label="Lead views"
            value={tab}
            options={["Inbox", "Analytics", "Notifications"]}
            onChange={(value) => {
              if (value === tab) return;
              const url = new URL(location.href);
              url.searchParams.set("view", value.toLowerCase());
              history.pushState(null, "", url);
              warn("");
            }}
          />
        )}
        {tab !== "Notifications" && (
          <div className="lead-tool-filter">
            <Dropdown
              label="Filter by tool"
              compact
              disabled={!tools}
              value={toolId || "all"}
              options={[
                { value: "all", label: "All tools" },
                ...(tools ?? []).map((t) => ({ value: t.id, label: t.name })),
              ]}
              onChange={(v) => chooseTool(v === "all" ? "" : v)}
            />
            {toolId && (
              <Button variant="quiet" onClick={() => chooseTool("")}>
                Clear
              </Button>
            )}
          </div>
        )}
      </div>
      {toolError && tab !== "Notifications" && (
        <p role="alert">
          {toolError}{" "}
          <Button variant="outline" onClick={() => retryTools((n) => n + 1)}>
            Retry
          </Button>
        </p>
      )}
      {!isId(workspace) && (
        <p role="alert">Choose a workspace to open its customer inbox.</p>
      )}
      {error && (
        <FetchError
          message={error}
          retry={() => {
            warn("");
            reload((v) => v + 1);
          }}
        />
      )}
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
              {!items && !error && <Loader label="Loading leads" />}
              {items?.length === 0 && (
                <div className="crm-empty">
                  {toolId ||
                  query.trim() ||
                  status !== "All" ||
                  followUp !== "all" ? (
                    <>
                      <h2>No matching inquiries</h2>
                      <Button
                        variant="outline"
                        onClick={() => {
                          chooseTool("");
                          search("");
                          filter("All");
                          setFollowUp("all");
                          paginate([""]);
                        }}
                      >
                        Clear filters
                      </Button>
                    </>
                  ) : (
                    <>
                      <h2>Collect your first inquiry</h2>
                      <p>
                        Open a tool and enable lead capture under Appearance.
                        Save a version, approve it and publish.
                      </p>
                      <p>
                        Share the public link or embed the tool. Requests appear
                        here after a customer submits their contact details.
                        Private previews do not create leads.
                      </p>
                      <Link
                        className="lib-edit-link"
                        href={"/workspaces/tools?workspace=" + workspace}
                      >
                        Open saved tools →
                      </Link>
                    </>
                  )}
                </div>
              )}
              {!!items?.length && (
                <div className="crm-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Source tool</th>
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
                              variant="quiet"
                              className="lead-customer"
                              onClick={() => {
                                if (selected === lead.id) return;
                                setDetailError("");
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
                          <td className="lead-origin">
                            <button
                              type="button"
                              title="Filter inbox by this tool"
                              onClick={() => chooseTool(lead.widgetId)}
                            >
                              {toolName(lead.widgetId)}
                            </button>
                          </td>
                          <td>
                            {lead.outcome || money(lead)}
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
              {(cursors.length > 1 || next) && (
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
              )}
            </section>
            <aside>
              {detailError ? (
                <section className="panel crm-empty" role="alert">
                  <p>{detailError}</p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      select("");
                      setDetailError("");
                      setDetail(undefined);
                    }}
                  >
                    Back to inbox
                  </Button>
                </section>
              ) : detail ? (
                <LeadDetails
                  toolName={toolName(detail.widgetId)}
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
        <Analytics
          workspace={workspace}
          tools={tools}
          toolId={toolId}
          chooseTool={chooseTool}
        />
      )}
      {isId(workspace) && tab === "Notifications" && (
        <Notifications workspace={workspace} />
      )}
    </main>
  );
}
function LeadDetails({
  toolName,
  workspace,
  lead,
  canErase,
  changed,
}: {
  workspace: string;
  toolName: string;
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
      <p className="lead-source-label">
        From <strong>{toolName}</strong>
        {lead.versionNumber ? " · Version " + lead.versionNumber : ""}
      </p>
      <p>{lead.contact || "Personal information removed"}</p>
      {lead.contact &&
        !lead.anonymizedAt &&
        (/^[^\s@?&#]+@[^\s@?&#]+$/.test(lead.contact) ? (
          <a
            className="crm-link"
            href={
              "mailto:" + encodeURIComponent(lead.contact).replace("%40", "@")
            }
          >
            Email customer
          </a>
        ) : (
          /^\+?[0-9 ()-]{6,24}$/.test(lead.contact) && (
            <a
              className="crm-link"
              href={"tel:" + lead.contact.replace(/[^+0-9]/g, "")}
            >
              Call customer
            </a>
          )
        ))}
      <strong className="crm-amount">{lead.outcome || money(lead)}</strong>
      <small>
        {lead.outcome ? "Original result" : "Original quote at submission"}
      </small>
      {!lead.anonymizedAt &&
        Array.isArray(lead.breakdown) &&
        lead.breakdown.length > 0 && (
          <details>
            <summary>Price breakdown</summary>
            <dl>
              {lead.breakdown.map((item, i) =>
                item &&
                typeof item.label === "string" &&
                typeof item.amount === "number" ? (
                  <div key={i}>
                    <dt>{item.label}</dt>
                    <dd>{money({ ...lead, quoteTotal: item.amount })}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </details>
        )}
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
              <dt>
                {Object.hasOwn(lead.answerLabels ?? {}, key)
                  ? lead.answerLabels?.[key]
                  : key}
              </dt>
              <dd>
                {Object.hasOwn(lead.displayAnswers ?? {}, key)
                  ? lead.displayAnswers?.[key]
                  : typeof value === "object"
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
function Analytics({
  workspace,
  tools,
  toolId,
  chooseTool,
}: {
  workspace: string;
  tools?: Tool[];
  toolId: string;
  chooseTool: (id: string) => void;
}) {
  const [revision, refresh] = useState(0);
  const [lastReport, finishReport] = useState("");
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === "visible") refresh((n) => n + 1);
    };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const [days, setDays] = useState("30"),
    [snapshot, setReport] = useState<
      Report & { toolId: string; period: string }
    >(),
    [error, warn] = useState("");
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    api<Report>(
      "/" +
        workspace +
        "/analytics?days=" +
        days +
        (toolId ? "&widgetId=" + toolId : ""),
      "GET",
      undefined,
      undefined,
      controller.signal,
    )
      .then((value) => {
        if (active) {
          setReport({ ...value, toolId, period: days });
          warn("");
        }
      })
      .catch((error) => {
        if (active) warn(message(error));
      })
      .finally(() => {
        if (active)
          finishReport(JSON.stringify([workspace, days, revision, toolId]));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [workspace, days, revision, toolId]);
  useWorkspaceRefresh(() => refresh((n) => n + 1));
  const loading =
    lastReport !== JSON.stringify([workspace, days, revision, toolId]);
  const report =
    snapshot?.toolId === toolId && snapshot.period === days
      ? snapshot
      : undefined;
  return (
    <section>
      <div className="heading">
        <div>
          <h2>
            {toolId ? tools?.find((t) => t.id === toolId)?.name : "All tools"} ·
            Performance
          </h2>
          <p>
            Started counts the first calculation attempt or an opted-in first
            edit. Quotes calculated counts each successful estimate, even
            without a submission. Views are opt-in.
          </p>
        </div>
        <Dropdown
          label="Reporting period"
          value={days}
          options={["7", "30", "90"]}
          onChange={(value) => {
            setDays(value);
            setReport(undefined);
          }}
        />
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => refresh((n) => n + 1)}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {error && (
        <FetchError
          message={error}
          retry={() => {
            warn("");
            refresh((n) => n + 1);
          }}
        />
      )}
      {!report && !error && <Loader label="Loading analytics" />}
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
                "% start-to-submission conversion (" +
                (report.totals.submit ?? 0) +
                " submissions / " +
                (report.totals.start ?? 0) +
                " starts)"}{" "}
            / {report.abandoned} starts without a submission
          </p>
          {!toolId && tools && report.byTool && (
            <ToolComparison
              tools={tools}
              counts={report.byTool}
              choose={(id) => {
                setReport(undefined);
                chooseTool(id);
              }}
            />
          )}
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
          <section className="panel crm-inbox daily-activity">
            <h3>
              Daily activity <small>UTC</small>
            </h3>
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
                    {[...report.daily]
                      .sort((a, b) => Date.parse(b.day) - Date.parse(a.day))
                      .map((row) => (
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
function ToolComparison({
  tools,
  counts,
  choose,
}: {
  tools: Tool[];
  counts: ToolCounts;
  choose: (id: string) => void;
}) {
  const ranked = [...tools]
    .filter((t) => t.status !== "deleted" || counts[t.id])
    .sort((a, b) => (counts[b.id]?.submit ?? 0) - (counts[a.id]?.submit ?? 0));
  if (!ranked.length) return null;
  return (
    <section className="panel crm-inbox tool-comparison">
      <h3>Tool performance</h3>
      <p>
        Sorted by submissions. Choose a tool to see its sources, devices and
        daily activity.
      </p>
      <div className="crm-table">
        <table>
          <thead>
            <tr>
              <th>Tool</th>
              <th>Views</th>
              <th>Started</th>
              <th>Calculated</th>
              <th>Submitted</th>
              <th>Start to submit</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((t) => {
              const row = counts[t.id] ?? {};
              return (
                <tr key={t.id}>
                  <th scope="row">
                    <button type="button" onClick={() => choose(t.id)}>
                      {t.name}
                    </button>
                  </th>
                  <td>{row.view ?? 0}</td>
                  <td>{row.start ?? 0}</td>
                  <td>{row.calculate ?? 0}</td>
                  <td>
                    <strong>{row.submit ?? 0}</strong>
                  </td>
                  <td>
                    {row.start
                      ? Math.min(
                          100,
                          (100 * (row.submit ?? 0)) / row.start,
                        ).toFixed(1) + "%"
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function dimensionLabel(field: string, value?: string) {
  if (!value || value === "unknown") return "Unavailable";
  if (field === "country" && /^[A-Z]{2}$/.test(value))
    return new Intl.DisplayNames(["en"], { type: "region" }).of(value) ?? value;
  return value === "qr"
    ? "QR code"
    : value.charAt(0).toUpperCase() + value.slice(1);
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
            {dimensionLabel(field, row[field])} / {row.eventType}
          </span>
          <strong>{row._count._all}</strong>
        </div>
      ))}
    </section>
  );
}
function Notifications({ workspace }: { workspace: string }) {
  const [historyError, setHistoryError] = useState("");
  const [settled, finishLoading] = useState("");
  const [preference, setPreference] = useState<{
      canViewDeliveries?: boolean;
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
  const loading = settled !== workspace + ":" + refresh;
  useEffect(() => {
    let active = true;

    api<{
      deliveryMode?: string;
      enabled: boolean;
      email: string | null;
      canViewDeliveries?: boolean;
    }>("/" + workspace + "/notifications/preferences")
      .then(async (settings) => {
        if (!active) return;
        setHistoryError("");
        setPreference(settings);
        warn("");
        if (!settings.canViewDeliveries) return;
        try {
          const history = await api<{ items: typeof deliveries }>(
            "/" + workspace + "/notifications/deliveries",
          );
          if (active) setDeliveries(history.items);
        } catch (error) {
          if (active) setHistoryError(message(error));
        }
      })
      .catch((error) => {
        if (active) warn(message(error));
      })
      .finally(() => {
        if (active) finishLoading(workspace + ":" + refresh);
      });
    return () => {
      active = false;
    };
  }, [workspace, refresh]);
  useWorkspaceRefresh(() => {
    if (!busy) reload((n) => n + 1);
  });
  return (
    <div className="lead-notifications">
      <section className="panel crm-detail">
        <h2>Email alerts</h2>
        {loading && !preference && <Loader label="Loading notifications" />}
        {error && (
          <Button
            variant="outline"
            disabled={busy || loading}
            onClick={() => reload((value) => value + 1)}
          >
            Retry preferences
          </Button>
        )}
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
            <label className="alert-choice">
              <input
                type="checkbox"
                checked={preference.enabled}
                disabled={busy || loading}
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
      {preference?.canViewDeliveries && (
        <section className="panel crm-detail">
          <div className="heading">
            <h2>Delivery history</h2>
            <Button
              variant="outline"
              disabled={busy || loading}
              onClick={() => reload((value) => value + 1)}
            >
              Refresh deliveries
            </Button>
          </div>
          {loading && !deliveries.length && <Skeleton />}
          {historyError && <p role="alert">{historyError}</p>}
          {!loading && !historyError && !deliveries.length && (
            <p>No lead notifications have been queued.</p>
          )}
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
                  Delivery needs attention. The worker retries temporary
                  failures automatically.
                </p>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
