"use client";
import { useState } from "react";
import Link from "next/link";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { csv, leadsKey, readLeads, type Lead } from "./data";
import "../library/library.css";
import "./studio.css";

export default function Leads() {
  const { data, fallback } = useWorkspace();
  const [items, setItems] = useState<Lead[]>(() => readLeads());
  const [query, search] = useState("");
  const [status, filter] = useState("All");
  const [selected, select] = useState<string>();
  const [message, notify] = useState("");

  if (!data) return fallback;
  const visible = items.filter(
    (item) =>
      data.tools.some((tool) => tool.id === item.toolId) &&
      (status === "All" || (item.status ?? "new") === status) &&
      (item.name + " " + item.email)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const current = items.find((item) => item.id === selected);
  function update(next: Lead) {
    try {
      const latest = readLeads();
      if (JSON.stringify(latest) !== JSON.stringify(items)) throw Error();
      const updated = items.map((item) => (item.id === next.id ? next : item));
      localStorage.setItem(leadsKey, JSON.stringify(updated));
      setItems(updated);
      notify("Lead updated on this device.");
    } catch {
      notify(
        "Another tab changed these leads. Reload to review the latest version.",
      );
    }
  }
  function exportCsv() {
    const blob = new Blob([csv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leads.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main className="lib leads">
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/analytics">Analytics</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Customer requests</small>
          <h1>Leads</h1>
          <p>{visible.length} requests match your filters.</p>
        </div>
        <button
          className="secondary"
          disabled={!visible.length}
          onClick={exportCsv}
        >
          Export CSV
        </button>
      </div>
      <div className="lead-stats">
        {["new", "qualified", "contacted", "closed"].map((value) => (
          <div className="panel" key={value}>
            <small>{value}</small>
            <strong>
              {items.filter((item) => (item.status ?? "new") === value).length}
            </strong>
          </div>
        ))}
      </div>
      <div className="lib-filters">
        <label>
          Search leads
          <input
            type="search"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
        </label>
        <Dropdown
          label="Lead status"
          value={status}
          options={["All", "new", "qualified", "contacted", "closed"]}
          onChange={filter}
        />
      </div>
      <p role="status">{message}</p>
      <div className="lead-grid">
        <section className="panel lib-card">
          <h2>Inbox</h2>
          {visible.length ? (
            <ul className="lead-list">
              {visible.map((item) => (
                <li key={item.id}>
                  <button
                    aria-pressed={selected === item.id}
                    onClick={() => select(item.id)}
                  >
                    <strong>{item.name}</strong>
                    <small>
                      {data.tools.find((tool) => tool.id === item.toolId)?.name}{" "}
                      · {item.status ?? "new"}
                    </small>
                    <time>{new Date(item.at).toLocaleDateString()}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No requests found.</p>
          )}
        </section>
        <section className="panel lib-card">
          {current ? (
            <>
              <h2>{current.name}</h2>
              <p>{current.result}</p>
              <dl>
                <dt>Contact</dt>
                <dd>
                  <a href={"mailto:" + encodeURIComponent(current.email)}>
                    {current.email}
                  </a>
                </dd>
                <dt>Consent</dt>
                <dd>{current.consent ? "Recorded" : "Legacy request"}</dd>
                <dt>Source</dt>
                <dd>{current.source ?? "Unknown"}</dd>
              </dl>
              <Dropdown
                label="Qualification"
                value={current.status ?? "new"}
                options={["new", "qualified", "contacted", "closed"]}
                onChange={(value) =>
                  update({ ...current, status: value as Lead["status"] })
                }
              />
              <label>
                Notes
                <textarea
                  maxLength={2000}
                  value={current.notes ?? ""}
                  onChange={(event) =>
                    update({ ...current, notes: event.target.value })
                  }
                />
              </label>
              <label>
                Follow-up date
                <input
                  type="date"
                  value={current.followUp ?? ""}
                  onChange={(event) =>
                    update({ ...current, followUp: event.target.value })
                  }
                />
              </label>
              <button
                onClick={() => {
                  if (current.consent)
                    location.href =
                      "mailto:" + encodeURIComponent(current.email);
                  else notify("Contact consent is missing for this request.");
                }}
              >
                Open email
              </button>
              <p>
                WhatsApp and automatic notifications will be available when
                delivery is connected.
              </p>
            </>
          ) : (
            <p>Select a request to review its details.</p>
          )}
        </section>
      </div>
      <p className="lead-note">
        Local requests are stored in this browser. Remove browser site data to
        clear them.
      </p>
    </main>
  );
}
