"use client";
import { useState } from "react";
import Link from "next/link";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { templates } from "../model";
import "../library/library.css";
export default function Tools() {
  const { data, save, error, fallback } = useWorkspace();
  const [query, search] = useState(""),
    [status, filter] = useState("All"),
    [sort, order] = useState("Newest"),
    [page, turn] = useState(0),
    [grid, layout] = useState(true),
    [ids, select] = useState<string[]>([]),
    [confirm, ask] = useState(false),
    [message, notify] = useState("");
  if (!data || error) return fallback;
  const rows = data.tools
    .filter(
      (t) =>
        t.name.toLowerCase().includes(query.trim().toLowerCase()) &&
        (status === "All" || (t.archived ? "Archived" : "Draft") === status),
    )
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : (b.savedAt ?? "").localeCompare(a.savedAt ?? ""),
    );
  const last = Math.max(0, Math.ceil(rows.length / 9) - 1),
    current = Math.min(page, last);
  function apply(action: "Archive" | "Restore" | "Delete") {
    if (!data) return;
    const tools =
      action === "Delete"
        ? data.tools.filter((t) => !ids.includes(t.id))
        : data.tools.map((t) =>
            ids.includes(t.id) ? { ...t, archived: action === "Archive" } : t,
          );
    if (save({ ...data, tools })) {
      select([]);
      ask(false);
      notify(action + " completed.");
    }
  }
  function reset() {
    turn(0);
    select([]);
    ask(false);
  }
  return (
    <main className="lib">
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/library">Template library</Link>
      </nav>
      <div className="lib-head">
        <div>
          <h1>My tools</h1>
          <p>Manage the drafts saved on this device.</p>
        </div>
        <Link className="primary" href="/library">
          Create a tool
        </Link>
      </div>
      <div className="lib-filters">
        <label>
          Search tools
          <input
            type="search"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
        </label>
        <Dropdown
          label="Status"
          value={status}
          options={["All", "Draft", "Archived"]}
          onChange={(v) => {
            filter(v);
            reset();
          }}
        />
        <Dropdown
          label="Sort by"
          options={["Newest", "Name"]}
          value={sort}
          onChange={(v) => {
            order(v);
            reset();
          }}
        />
        <button aria-pressed={grid} onClick={() => layout(true)}>
          Grid
        </button>
        <button aria-pressed={!grid} onClick={() => layout(false)}>
          List
        </button>
      </div>
      {ids.length > 0 && (
        <div className="lib-actions">
          <strong>{ids.length} selected</strong>
          {confirm ? (
            <>
              <span>Permanently delete the selected tools?</span>
              <button onClick={() => apply("Delete")}>Confirm delete</button>
              <button onClick={() => ask(false)}>Cancel</button>
            </>
          ) : (
            <>
              <button onClick={() => apply("Archive")}>Archive</button>
              <button onClick={() => apply("Restore")}>Restore</button>
              <button onClick={() => ask(true)}>Delete</button>
            </>
          )}
          <button onClick={reset}>Clear selection</button>
        </div>
      )}
      <p role="status">{message}</p>
      <div className={grid ? "lib-grid" : "lib-list"}>
        {rows.slice(current * 9, current * 9 + 9).map((t) => (
          <article className="panel lib-card" key={t.id}>
            <label>
              <input
                type="checkbox"
                aria-label={"Select " + t.name}
                checked={ids.includes(t.id)}
                onChange={() => {
                  ask(false);
                  select(
                    ids.includes(t.id)
                      ? ids.filter((id) => id !== t.id)
                      : [...ids, t.id],
                  );
                }}
              />
              {t.archived ? "Archived" : "Draft"}
            </label>
            <h2>
              <Link href={"/tools/detail?id=" + encodeURIComponent(t.id)}>
                {t.name}
              </Link>
            </h2>
            <p>{templates[t.template].title}</p>
          </article>
        ))}
      </div>
      {!rows.length && (
        <p>No tools match. Create a tool or change your filters.</p>
      )}
      {last > 0 && (
        <nav aria-label="Tool pages">
          <button disabled={!current} onClick={() => turn(current - 1)}>
            Previous
          </button>
          Page {current + 1} of {last + 1}
          <button disabled={current === last} onClick={() => turn(current + 1)}>
            Next
          </button>
        </nav>
      )}
    </main>
  );
}
