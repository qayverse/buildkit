"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Brand } from "../../shared";
import { Button, Skeleton } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, reason } from "../../onboarding/store";
import "../../library/library.css";

type Widget = {
  id: string;
  workspaceId: string;
  name: string;
  status: string;
  config: {
    fields?: {
      id: string;
      label: string;
      type: string;
      defaultValue?: unknown;
    }[];
  };
};
type Simulation = {
  total: number;
  currency: string;
  validationErrors: { message: string }[];
  decisions: { label: string }[];
};
export default function ConnectedTools() {
  const [workspace, setWorkspace] = useState("");
  const [items, setItems] = useState<Widget[]>();
  const [error, warn] = useState("");
  const [query, search] = useState("");
  const [status, filter] = useState("All");
  const [sort, order] = useState("updated_desc");
  const [cursors, paginate] = useState<string[]>([""]);
  const [next, setNext] = useState<string | null>(null);
  const [selected, choose] = useState<Widget>();
  const [values, edit] = useState<Record<string, string>>({});
  const [simulation, show] = useState<Simulation>();
  const [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    const id = new URLSearchParams(location.search).get("workspace") || "";
    const timer = setTimeout(async () => {
      if (!isId(id)) {
        warn("Choose a workspace from the workspace directory.");
        return;
      }
      try {
        const parameters = new URLSearchParams({ limit: "10", sort });
        if (query.trim()) parameters.set("q", query.trim());
        if (status !== "All") parameters.set("status", status);
        if (cursors.at(-1)) parameters.set("cursor", cursors.at(-1)!);
        const result = await api<{
          items: Widget[];
          nextCursor: string | null;
        }>("/" + id + "/widgets?" + parameters);
        if (active) {
          setWorkspace(id);
          setItems(result.items);
          setNext(result.nextCursor);
          warn("");
        }
      } catch (failure) {
        if (active) {
          setItems(undefined);
          choose(undefined);
          warn(reason(failure));
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, status, sort, cursors]);
  return (
    <main className="lib">
      <Brand />
      <nav>
        <Link href={"/workspaces?workspace=" + workspace}>
          Workspace dashboard
        </Link>
        <Link href="/workspaces">Switch workspace</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Connected workspace</small>
          <h1>Saved tools</h1>
          <p>
            Drafts saved to your workspace and evaluated by the pricing service.
          </p>
        </div>
      </div>
      <div className="lib-filters">
        <label>
          Search saved tools
          <input
            type="search"
            maxLength={120}
            value={query}
            onChange={(event) => {
              search(event.target.value);
              paginate([""]);
            }}
          />
        </label>
        <Dropdown
          label="Tool status"
          value={status}
          options={["All", "draft", "published", "archived"]}
          onChange={(value) => {
            filter(value);
            paginate([""]);
          }}
        />
        <Dropdown
          label="Sort tools"
          value={sort}
          options={["updated_desc", "updated_asc", "name_asc"]}
          onChange={(value) => {
            order(value);
            paginate([""]);
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <Skeleton />}
      {items?.length === 0 && <p>No saved tools match this view.</p>}
      <div className="lib-grid">
        {items?.map((item) => (
          <article className="panel lib-card" key={item.id}>
            <small>{item.status}</small>
            <h2>{item.name}</h2>
            <Button
              onClick={() => {
                choose(item);
                edit(
                  Object.fromEntries(
                    (item.config.fields ?? []).map((field) => [
                      field.id,
                      String(field.defaultValue ?? ""),
                    ]),
                  ),
                );
                show(undefined);
              }}
            >
              Test {item.name}
            </Button>
          </article>
        ))}
      </div>
      <nav>
        <Button
          disabled={cursors.length === 1}
          onClick={() => paginate(cursors.slice(0, -1))}
        >
          Previous
        </Button>
        <span>Page {cursors.length}</span>
        <Button
          disabled={!next}
          onClick={() => {
            if (next) paginate([...cursors, next]);
          }}
        >
          Next
        </Button>
      </nav>
      {selected && (
        <section className="panel lib-card">
          <h2>Server simulation</h2>
          <p>{selected.name}</p>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (busy) return;
              wait(true);
              warn("");
              try {
                const inputs = Object.fromEntries(
                  (selected.config.fields ?? []).map((field) => [
                    field.id,
                    ["number", "range"].includes(field.type)
                      ? Number(values[field.id])
                      : field.type === "boolean"
                        ? values[field.id] === "true"
                        : values[field.id],
                  ]),
                );
                const result = await api<Simulation>(
                  "/" + workspace + "/widgets/" + selected.id + "/simulate",
                  "POST",
                  { inputs },
                );
                show(result);
              } catch (failure) {
                warn(reason(failure));
              } finally {
                wait(false);
              }
            }}
          >
            {(selected.config.fields ?? []).map((field) => (
              <label key={field.id}>
                {field.label}
                {field.type === "boolean" ? (
                  <select
                    value={values[field.id]}
                    onChange={(event) =>
                      edit({ ...values, [field.id]: event.target.value })
                    }
                  >
                    <option value="false">No</option>
                    <option value="true">Yes</option>
                  </select>
                ) : (
                  <input
                    required
                    type={
                      ["number", "range"].includes(field.type)
                        ? "number"
                        : "text"
                    }
                    step="any"
                    value={values[field.id]}
                    onChange={(event) =>
                      edit({ ...values, [field.id]: event.target.value })
                    }
                  />
                )}
              </label>
            ))}
            <Button type="submit" disabled={busy}>
              {busy ? "Calculating…" : "Calculate on server"}
            </Button>
          </form>
          {simulation && (
            <div aria-live="polite">
              {simulation.validationErrors.length ? (
                simulation.validationErrors.map((item) => (
                  <p key={item.message}>{item.message}</p>
                ))
              ) : (
                <output>
                  {simulation.decisions.length
                    ? simulation.decisions.map((item) => item.label).join(" · ")
                    : new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: simulation.currency,
                      }).format(simulation.total)}
                </output>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
