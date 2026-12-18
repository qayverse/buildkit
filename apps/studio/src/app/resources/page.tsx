"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileUp, FileText, ArrowRight, Layers, Check } from "lucide-react";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { currencies } from "../onboarding/discovery";
import {
  parseRates,
  checkRows,
  changes,
  affected,
  applyVersion,
  type RateCard,
  type RateRow,
} from "./data";
import { Assistant } from "./assistant";
import "../library/library.css";
import "./resources.css";
export default function Resources() {
  const { data, save, error, fallback } = useWorkspace();
  const [tab, show] = useState("Rate cards"),
    [query, search] = useState(""),
    [card, open] = useState<RateCard>(),
    [rows, edit] = useState<RateRow[]>(),
    [source, setSource] = useState(""),
    [original, setOriginal] = useState(""),
    [name, setName] = useState(""),
    [currency, setCurrency] = useState("USD"),
    [message, notify] = useState(""),
    [busy, wait] = useState(false),
    [progress, advance] = useState(0),
    [selected, select] = useState<string[]>([]),
    [review, confirm] = useState(false),
    [approved, approve] = useState(false),
    [version, chooseVersion] = useState(0);
  const reader = useRef<FileReader | null>(null);
  const [last, setLast] = useState<File | null>(null);
  useEffect(() => () => reader.current?.abort(), []);
  if (!data || error) return fallback;
  const cards = data.rateCards ?? [];
  function cancel() {
    reader.current?.abort();
    reader.current = null;
    wait(false);
    advance(0);
  }
  function upload(file: File | undefined) {
    if (!file) return;
    cancel();
    setLast(file);
    notify("");
    confirm(false);
    approve(false);
    select([]);
    if (file.size > 65536) {
      notify("Choose a file under 64 KB.");
      return;
    }
    if (!/\.(csv|pdf|xlsx)$/i.test(file.name)) {
      notify("Choose a CSV, PDF or Excel file.");
      return;
    }
    if (!/\.csv$/i.test(file.name)) {
      notify(
        "PDF and Excel extraction is awaiting connection. Export this rate card as CSV to review it now.",
      );
      return;
    }
    wait(true);
    const current = new FileReader();
    reader.current = current;
    current.onprogress = (e) => {
      if (e.lengthComputable) advance(Math.round((e.loaded / e.total) * 100));
    };
    current.onerror = () => {
      if (reader.current === current) {
        notify("Couldn’t read the file. Try again.");
        wait(false);
      }
    };
    current.onload = () => {
      if (reader.current !== current) return;
      try {
        const text = String(current.result);
        const parsed = parseRates(text);
        edit(parsed);
        setSource(file.name.slice(0, 200));
        setOriginal(text);
        if (!card) setName(file.name.replace(/\.csv$/i, "").slice(0, 80));
        advance(100);
      } catch (e) {
        notify(e instanceof Error ? e.message : "Check the file.");
      } finally {
        wait(false);
      }
    };
    current.readAsText(file, "utf-8");
  }
  const rowError = rows ? checkRows(rows) : "";
  const impacted = card ? affected(card, data.tools) : [];
  const differences = rows ? changes(card?.versions[0]?.rows ?? [], rows) : [];
  function close() {
    cancel();
    edit(undefined);
    open(undefined);
    setOriginal("");
    select([]);
    confirm(false);
    approve(false);
    notify("");
  }
  return (
    <main className="lib resources">
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/tools">My tools</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Workspace resources</small>
          <h1>Build with your knowledge</h1>
          <p>Bring your rates into a reviewable draft.</p>
        </div>
        <FileText size={40} />
      </div>
      <div className="lib-actions">
        {["Rate cards", "AI assistant"].map((t) => (
          <button
            aria-pressed={tab === t}
            key={t}
            onClick={() => {
              cancel();
              show(t);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "AI assistant" ? (
        <Assistant data={data} save={save} />
      ) : (
        <>
          {!rows && (
            <>
              <div
                className="resource-drop panel"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files.length !== 1) {
                    notify("Drop one file at a time.");
                    return;
                  }
                  upload(e.dataTransfer.files[0]);
                }}
              >
                <FileUp />
                <h2>{card ? "Update " + card.name : "Import a rate card"}</h2>
                <p>CSV · up to 100 rows and 64 KB</p>
                <label className="secondary">
                  Choose document
                  <input
                    aria-label="Choose document"
                    type="file"
                    accept=".csv,.pdf,.xlsx"
                    onChange={(e) => {
                      upload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <a
                  download="rates.csv"
                  href="data:text/csv,name%2Crate%2Cfee%0AStandard%2C2.50%2C0"
                >
                  Download CSV template
                </a>
                {card && <button onClick={close}>Cancel update</button>}
              </div>
              {busy && (
                <div role="status">
                  <progress value={progress} max={100} />
                  Reading document…{" "}
                  <button onClick={cancel}>Cancel processing</button>
                </div>
              )}
            </>
          )}
          {message && (
            <div role="alert">
              {message}
              {last && !busy && (
                <button onClick={() => upload(last ?? undefined)}>
                  Retry file
                </button>
              )}
            </div>
          )}
          {rows && (
            <section className="panel lib-card">
              <div className="heading">
                <h2>
                  {review ? "Approve rate changes" : "Review extracted rates"}
                </h2>
                <button onClick={close}>Discard import</button>
              </div>
              <p>
                {source} · {rows.length} rows
              </p>
              {!review ? (
                <>
                  <div className="lib-filters">
                    <label>
                      Rate-card name
                      <input
                        value={name}
                        maxLength={80}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <Dropdown
                      label="Currency"
                      value={currency}
                      options={currencies}
                      onChange={setCurrency}
                    />
                  </div>
                  <div className="resource-compare">
                    <details>
                      <summary>Original source</summary>
                      <pre>{original}</pre>
                    </details>
                    <div className="resource-table">
                      <table>
                        <caption>Editable rates</caption>
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Unit rate</th>
                            <th>Fixed fee</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r, i) => (
                            <tr key={i}>
                              {(["name", "rate", "fee"] as const).map((k) => (
                                <td key={k}>
                                  <input
                                    aria-label={k + " row " + (i + 1)}
                                    value={r[k]}
                                    maxLength={k === "name" ? 60 : 9}
                                    onChange={(e) =>
                                      edit(
                                        rows.map((v, n) =>
                                          n === i
                                            ? { ...v, [k]: e.target.value }
                                            : v,
                                        ),
                                      )
                                    }
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  {rowError && <p role="alert">{rowError}</p>}
                  <button
                    className="primary"
                    disabled={!!rowError || !name.trim() || busy}
                    onClick={() => confirm(true)}
                  >
                    Review changes <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <h3>Changes from the latest version</h3>
                  <ul>
                    {differences.map((d) => (
                      <li key={d.name}>
                        {d.name} · {d.status}
                        {d.status === "Changed" &&
                          " · " + d.old?.rate + " → " + d.next?.rate}
                      </li>
                    ))}
                  </ul>
                  <h3>Affected tools</h3>
                  {!impacted.length && (
                    <p>No tools are linked to this rate card.</p>
                  )}
                  {impacted.map((t) => {
                    const eligible =
                      !t.archived &&
                      !t.live &&
                      !t.rules &&
                      t.template !== 3 &&
                      t.template !== 4 &&
                      (t.currency ?? "USD") === currency &&
                      rows.some((r) => r.name === t.rateSource?.row);
                    return (
                      <label key={t.id}>
                        <input
                          type="checkbox"
                          disabled={!eligible}
                          checked={selected.includes(t.id)}
                          onChange={() =>
                            select(
                              selected.includes(t.id)
                                ? selected.filter((id) => id !== t.id)
                                : [...selected, t.id],
                            )
                          }
                        />
                        {t.name}
                        {!eligible && " · Requires individual review"}
                      </label>
                    );
                  })}
                  <label>
                    <input
                      type="checkbox"
                      checked={approved}
                      onChange={(e) => approve(e.target.checked)}
                    />
                    I reviewed the rates, currency and selected tools.
                  </label>
                  <div className="lib-actions">
                    <button
                      onClick={() => {
                        confirm(false);
                        approve(false);
                      }}
                    >
                      Back to corrections
                    </button>
                    <button
                      className="primary"
                      disabled={!approved || !!rowError}
                      onClick={() => {
                        try {
                          const target = card ?? {
                            id: crypto.randomUUID(),
                            name: name.trim(),
                            versions: [],
                          };
                          if (
                            target.versions.length >= 20 ||
                            (!card && cards.length >= 30)
                          )
                            throw Error(
                              "This workspace has reached its local rate-card storage limit.",
                            );
                          const next = applyVersion(
                            data,
                            { ...target, name: name.trim() },
                            {
                              id: crypto.randomUUID(),
                              at: new Date().toISOString(),
                              source,
                              currency,
                              rows,
                            },
                            selected,
                          );
                          if (save(next)) {
                            close();
                            notify("Rate card approved and saved.");
                          }
                        } catch (e) {
                          notify(
                            e instanceof Error
                              ? e.message
                              : "Couldn’t save rates.",
                          );
                        }
                      }}
                    >
                      <Check />
                      Approve and save
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
          {!rows && (
            <>
              <div className="heading">
                <h2>Rate-card library</h2>
                <label>
                  Search rate cards
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              </div>
              <div className="lib-grid">
                {cards
                  .filter((c) =>
                    c.name.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((c) => (
                    <article className="panel lib-card" key={c.id}>
                      <Layers />
                      <h2>{c.name}</h2>
                      <p>
                        {c.versions[0].currency} · {c.versions[0].rows.length}{" "}
                        rates · Version {c.versions.length}
                      </p>
                      <button
                        onClick={() => {
                          open(c);
                          chooseVersion(0);
                          setName(c.name);
                          setCurrency(c.versions[0].currency);
                        }}
                      >
                        Open rate card
                      </button>
                    </article>
                  ))}
              </div>
              {!cards.length && (
                <p>Import your first rate card to start a version history.</p>
              )}
            </>
          )}
          {card && !rows && (
            <section className="panel lib-card">
              <h2>{card.name}</h2>
              <Dropdown
                label="Version history"
                options={card.versions.map(
                  (v, i) =>
                    String(card.versions.length - i) +
                    " · " +
                    new Date(v.at).toLocaleString(),
                )}
                value={
                  String(card.versions.length - version) +
                  " · " +
                  new Date(card.versions[version].at).toLocaleString()
                }
                onChange={(v) =>
                  chooseVersion(
                    card.versions.length - Number(v.split(" · ")[0]),
                  )
                }
              />
              <p>{card.versions[version].source}</p>
              <ul>
                {card.versions[version].rows.map((r) => (
                  <li key={r.name}>
                    {r.name} · {r.rate} per unit + {r.fee} fee
                  </li>
                ))}
              </ul>
              <p>Import a file above to propose the next version.</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
