"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Activity,
  Users,
  Building2,
  Layers,
  CreditCard,
  ScrollText,
  RefreshCw,
  Search,
} from "lucide-react";
import { Brand } from "../shared";
import { Dropdown } from "../dropdown";
import { Overlay, Skeleton } from "../controls";
import { validAdmin, type AdminData, type AdminRecord } from "./contracts";
import "../library/library.css";
import "./admin.css";

const tabs = [
  "Overview",
  "Users",
  "Workspaces",
  "Subscriptions",
  "Templates",
  "Usage & costs",
  "Audit logs",
  "System health",
];
type Collection =
  "users" | "workspaces" | "subscriptions" | "templates" | "services";
const collections: Record<string, Collection> = {
  Users: "users",
  Workspaces: "workspaces",
  Subscriptions: "subscriptions",
  Templates: "templates",
  "System health": "services",
};

export default function Administration() {
  const [data, setData] = useState<AdminData>();
  const [loading, wait] = useState(true);
  const [error, warn] = useState("");
  const [tab, show] = useState("Overview");
  const [query, search] = useState("");
  const [status, filter] = useState("All");
  const [page, paginate] = useState(0);
  const [selected, select] = useState<AdminRecord>();
  const [reason, explain] = useState("");
  const [confirmId, confirm] = useState("");
  const [action, choose] = useState("");
  const [busy, work] = useState(false);
  const [message, notify] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const details = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const operation = useRef("");
  useEffect(() => {
    let mounted = true;
    const request = new AbortController();
    controller.current = request;
    const timer = setTimeout(() => request.abort(), 15000);
    fetch("/api/admin", { cache: "no-store", signal: request.signal })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403)
          throw Error(
            "Administrator access with MFA and an explicit support scope is required.",
          );
        if (!response.ok)
          throw Error("Administration service is awaiting connection.");
        const text = await response.text();
        if (text.length > 500000)
          throw Error("Administration response is too large.");
        const value: unknown = JSON.parse(text);
        if (!validAdmin(value))
          throw Error("Administrator scope and MFA could not be verified.");
        if (mounted) setData(value);
      })
      .catch((failure) => {
        if (mounted)
          warn(
            request.signal.aborted
              ? "Administration request timed out. Reload to try again."
              : failure instanceof Error
                ? failure.message
                : "Couldn’t load administration.",
          );
      })
      .finally(() => {
        clearTimeout(timer);
        if (mounted) wait(false);
      });
    return () => {
      mounted = false;
      clearTimeout(timer);
      request.abort();
      controller.current?.abort();
    };
  }, []);
  const collection = collections[tab];
  const records = collection && data ? data[collection] : [];
  const matches = records.filter(
    (record) =>
      (status === "All" || record.status === status) &&
      (record.name + " " + record.id + " " + record.detail)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(matches.length / 10) - 1),
  );
  function navigate(next: string) {
    show(next);
    search("");
    filter("All");
    paginate(0);
    select(undefined);
    notify("");
  }
  function prepare(kind: string) {
    choose(kind);
    explain("");
    confirm("");
    operation.current = crypto.randomUUID();
    details.current?.close();
    dialog.current?.showModal();
  }
  async function submit() {
    if (
      !data ||
      !selected ||
      !collection ||
      busy ||
      !reason.trim() ||
      confirmId !== selected.id
    )
      return;
    work(true);
    warn("");
    const request = new AbortController();
    controller.current = request;
    const timer = setTimeout(() => request.abort(), 15000);
    try {
      const response = await fetch("/api/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": operation.current,
          "If-Match": selected.revision,
        },
        body: JSON.stringify({
          collection,
          id: selected.id,
          action,
          reason: reason.trim(),
          scope: data.scope,
        }),
        signal: request.signal,
      });
      if (response.status === 401 || response.status === 403) {
        setData(undefined);
        throw Error(
          "Administrator access expired. Authenticate with MFA again.",
        );
      }
      if (!response.ok)
        throw Error(
          response.status === 409
            ? "This record changed. Reload and review it again."
            : response.status === 429
              ? "Too many requests. Try again later."
              : "Couldn’t complete this action. Retry after checking service availability.",
        );
      const text = await response.text();
      if (text.length > 500000)
        throw Error("Administration response is too large.");
      const value: unknown = JSON.parse(text);
      if (!validAdmin(value) || value.scope !== data.scope)
        throw Error("The response scope could not be verified.");
      setData(value);
      select(undefined);
      dialog.current?.close();
      notify("Administration service confirmed the change.");
    } catch (failure) {
      warn(
        request.signal.aborted
          ? "Action timed out. Retry to check its status."
          : failure instanceof Error
            ? failure.message
            : "Action failed.",
      );
    } finally {
      clearTimeout(timer);
      work(false);
    }
  }
  return (
    <main className="lib admin">
      <Brand />
      <nav>
        <Link href="/">Workspace dashboard</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Platform control center</small>
          <h1>Administration</h1>
          <p>Review platform activity and scoped support actions.</p>
        </div>
        <ShieldCheck size={38} />
      </div>
      {error && (
        <div role="alert" className="admin-alert">
          {error}
          <button onClick={() => location.reload()}>
            <RefreshCw />
            Reload administration
          </button>
        </div>
      )}
      <p role="status">{message}</p>
      {loading ? (
        <Skeleton />
      ) : !data ? (
        <section className="panel lib-card">
          <ShieldCheck />
          <h2>Administrator verification required</h2>
          <p>
            Connect the administration service to verify MFA, support scope and
            permissions.
          </p>
        </section>
      ) : (
        <>
          <div className="admin-scope">
            <ShieldCheck />
            Verified support scope · {data.scope}
          </div>
          <div className="admin-layout">
            <aside className="panel admin-nav">
              {tabs.map((name, index) => {
                const Icon = [
                  Activity,
                  Users,
                  Building2,
                  CreditCard,
                  Layers,
                  Activity,
                  ScrollText,
                  Activity,
                ][index];
                return (
                  <button
                    key={name}
                    aria-current={tab === name ? "page" : undefined}
                    onClick={() => navigate(name)}
                  >
                    <Icon />
                    {name}
                  </button>
                );
              })}
            </aside>
            <div>
              {tab === "Overview" && (
                <>
                  <div className="admin-metrics">
                    {[
                      ["Users", data.users.length],
                      ["Workspaces", data.workspaces.length],
                      ["Subscriptions", data.subscriptions.length],
                      [
                        "Services degraded",
                        data.services.filter(
                          (service) => service.status !== "active",
                        ).length,
                      ],
                    ].map(([label, value]) => (
                      <section className="panel lib-card" key={label}>
                        <small>{label}</small>
                        <strong>{value}</strong>
                      </section>
                    ))}
                  </div>
                  <section className="panel lib-card">
                    <h2>Recent administration activity</h2>
                    <p>
                      Counts cover the records returned in this support scope.
                    </p>
                    {data.audit.slice(0, 5).map((entry) => (
                      <p key={entry.id}>
                        {entry.action} · {entry.actor} ·{" "}
                        {new Date(entry.at).toLocaleString()}
                      </p>
                    ))}
                    {!data.audit.length && (
                      <p>No activity recorded in this scope.</p>
                    )}
                  </section>
                </>
              )}
              {collection && (
                <section className="panel lib-card">
                  <h2>{tab}</h2>
                  <div className="lib-filters">
                    <label>
                      <Search size={16} />
                      Search records
                      <input
                        type="search"
                        value={query}
                        onChange={(event) => {
                          search(event.target.value);
                          paginate(0);
                        }}
                      />
                    </label>
                    <Dropdown
                      label="Record status"
                      value={status}
                      options={[
                        "All",
                        "active",
                        "suspended",
                        "degraded",
                        "inactive",
                      ]}
                      onChange={(value) => {
                        filter(value);
                        paginate(0);
                      }}
                    />
                  </div>
                  {matches.length ? (
                    <div className="admin-table">
                      <table>
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Status</th>
                            <th>Last update</th>
                            <th>Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {matches
                            .slice(currentPage * 10, currentPage * 10 + 10)
                            .map((record) => (
                              <tr key={record.id}>
                                <td>{record.name}</td>
                                <td>
                                  <span
                                    className={"admin-state " + record.status}
                                  >
                                    {record.status}
                                  </span>
                                </td>
                                <td>
                                  {new Date(
                                    record.updatedAt,
                                  ).toLocaleDateString()}
                                </td>
                                <td>
                                  <button
                                    onClick={() => {
                                      select(record);
                                      details.current?.showModal();
                                    }}
                                  >
                                    Inspect {record.name}
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p>No records match these filters.</p>
                  )}
                  {matches.length > 10 && (
                    <nav aria-label="Record pagination">
                      <button
                        disabled={!currentPage}
                        onClick={() => paginate(currentPage - 1)}
                      >
                        Previous
                      </button>
                      <span>Page {currentPage + 1}</span>
                      <button
                        disabled={(currentPage + 1) * 10 >= matches.length}
                        onClick={() => paginate(currentPage + 1)}
                      >
                        Next
                      </button>
                    </nav>
                  )}
                </section>
              )}
              {tab === "Usage & costs" && (
                <section className="panel lib-card">
                  <h2>AI and platform usage</h2>
                  <p>
                    Measured usage and costs supplied by the platform service.
                  </p>
                  <div className="admin-metrics">
                    {data.metrics.map((metric) => (
                      <article className="panel lib-card" key={metric.label}>
                        <small>{metric.label}</small>
                        <strong>{metric.value.toLocaleString()}</strong>
                        <span>{metric.unit}</span>
                      </article>
                    ))}
                  </div>
                  {!data.metrics.length && (
                    <p>Usage and cost data are unavailable.</p>
                  )}
                </section>
              )}
              {tab === "Audit logs" && (
                <section className="panel lib-card">
                  <h2>Audit trail</h2>
                  <label>
                    Search audit logs
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => search(event.target.value)}
                    />
                  </label>
                  {data.audit
                    .filter((entry) =>
                      (entry.actor + entry.action + entry.scope)
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                    )
                    .map((entry) => (
                      <article className="admin-audit" key={entry.id}>
                        <strong>{entry.action}</strong>
                        <p>
                          {entry.actor} · {entry.scope}
                        </p>
                        <time>{new Date(entry.at).toLocaleString()}</time>
                      </article>
                    ))}
                  {!data.audit.length && <p>No audit entries available.</p>}
                </section>
              )}
            </div>
          </div>
        </>
      )}
      <Overlay panel={details} title="record details">
        {selected && (
          <>
            <h2>{selected.name}</h2>
            <dl>
              <dt>Record ID</dt>
              <dd>{selected.id}</dd>
              <dt>Status</dt>
              <dd>{selected.status}</dd>
              <dt>Details</dt>
              <dd>{selected.detail}</dd>
            </dl>
            <div className="lib-actions">
              {(collection === "users" || collection === "workspaces") && (
                <button
                  onClick={() =>
                    prepare(
                      selected.status === "suspended" ? "restore" : "suspend",
                    )
                  }
                >
                  {selected.status === "suspended"
                    ? "Restore access"
                    : "Suspend access"}
                </button>
              )}
              {collection === "subscriptions" && (
                <button onClick={() => prepare("reconcile-subscription")}>
                  Reconcile subscription
                </button>
              )}
              {collection === "templates" && (
                <button
                  onClick={() =>
                    prepare(
                      selected.status === "active"
                        ? "retire-template"
                        : "activate-template",
                    )
                  }
                >
                  {selected.status === "active"
                    ? "Retire template"
                    : "Activate template"}
                </button>
              )}
              {collection === "services" && (
                <button onClick={() => prepare("refresh-health")}>
                  Request health check
                </button>
              )}
            </div>
          </>
        )}
      </Overlay>
      <Overlay panel={dialog} title="confirm administration action">
        <h2>Confirm {action.replaceAll("-", " ")}</h2>
        <p>
          {selected?.name} · {data?.scope}
        </p>
        <p>
          This action is recorded in the platform audit trail after server
          confirmation.
        </p>
        <label>
          Support reason
          <textarea
            maxLength={1000}
            value={reason}
            onChange={(event) => explain(event.target.value)}
          />
        </label>
        <label>
          Type record ID to confirm
          <input
            value={confirmId}
            onChange={(event) => confirm(event.target.value)}
          />
        </label>
        <div className="lib-actions">
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={
              busy || !reason.trim() || confirmId !== selected?.id || !data
            }
            onClick={submit}
          >
            {busy ? "Submitting action…" : "Confirm action"}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </Overlay>
    </main>
  );
}
