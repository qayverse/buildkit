"use client";
import { useState } from "react";
import Link from "next/link";
import { Brand, useWorkspace } from "../shared";
import { initialDocument } from "../builder/document";
import { validate, evaluate, type Rules, type Condition } from "./engine";
import type { Tool } from "../model";
import "../library/library.css";
export default function RulesPage() {
  const { data, save, error, fallback } = useWorkspace();
  if (!data || error) return fallback;
  const id = new URLSearchParams(location.search).get("id"),
    tool = data.tools.find((t) => t.id === id);
  if (!tool || tool.archived)
    return (
      <main className="lib">
        <h1>Rules unavailable</h1>
        <Link href="/tools">My tools</Link>
      </main>
    );
  return (
    <Editor
      key={id}
      tool={tool}
      persist={(rules) =>
        save({
          ...data,
          tools: data.tools.map((t) =>
            t.id === id
              ? { ...t, rules, savedAt: new Date().toISOString() }
              : t,
          ),
        })
      }
    />
  );
}
function Editor({
  tool,
  persist,
}: {
  tool: Tool;
  persist: (r: Rules) => boolean;
}) {
  const doc = tool.builder ?? initialDocument(tool.name);
  const [r, set] = useState<Rules>(
    () =>
      tool.rules ?? {
        version: 1,
        quantity: doc.fields.find((f) => f.kind === "Quantity")!.id,
        rate: tool.rate,
        fee: tool.fee,
        minimum: "1",
        maximum: "999999",
        prices: [],
        visibility: [],
      },
  );
  const [values, input] = useState<Record<string, string>>({}),
    [message, notify] = useState(""),
    [tab, show] = useState("Pricing");
  const issue = validate(r, doc);
  function update(change: Partial<Rules>) {
    set({ ...r, ...change });
    notify("Unsaved changes");
  }
  function condition(c: Condition, change: (c: Condition) => void) {
    return (
      <div className="lib-filters">
        <label>
          When field
          <select
            value={c.field}
            onChange={(e) => change({ ...c, field: e.target.value })}
          >
            {doc.fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Equals
          <input
            maxLength={200}
            value={c.equals}
            onChange={(e) => change({ ...c, equals: e.target.value })}
          />
        </label>
      </div>
    );
  }
  const first = { field: doc.fields[0].id, equals: "" };
  return (
    <main className="lib">
      <Brand />
      <nav>
        <Link href={"/tools/detail?id=" + tool.id}>Tool details</Link>
        <Link href={"/builder?id=" + tool.id}>Visual builder</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>{tool.name}</small>
          <h1>Rules and pricing</h1>
          <p>Define prices, conditions and customer results.</p>
        </div>
        <button
          className="primary"
          disabled={!!issue}
          onClick={() => {
            if (persist(r)) notify("Rules saved.");
          }}
        >
          Save rules
        </button>
      </div>
      <div className="lib-actions">
        {["Pricing", "Conditions", "Lookup table", "Test rules"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
            {t}
          </button>
        ))}
      </div>
      {issue && <p role="alert">{issue}</p>}
      <p role="status">{message}</p>
      {tab === "Pricing" && (
        <section className="panel lib-card">
          <h2>Formula</h2>
          <p>
            Quantity × rate + fixed fee. Prices round half up to two decimal
            places.
          </p>
          <label>
            Quantity field
            <select
              value={r.quantity}
              onChange={(e) => update({ quantity: e.target.value })}
            >
              {doc.fields
                .filter((f) => ["Quantity", "Number"].includes(f.kind))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
            </select>
          </label>
          <div className="lib-grid">
            {(["rate", "fee", "minimum", "maximum"] as const).map((key) => (
              <label key={key}>
                {
                  {
                    rate: "Unit rate",
                    fee: "Fixed fee",
                    minimum: "Minimum quantity",
                    maximum: "Maximum quantity",
                  }[key]
                }
                <input
                  inputMode="decimal"
                  maxLength={9}
                  value={r[key]}
                  onChange={(e) => update({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </section>
      )}
      {tab === "Conditions" && (
        <>
          <section className="panel lib-card">
            <h2>Conditional visibility</h2>
            {r.visibility.map((rule, i) => (
              <fieldset key={i}>
                <legend>Visibility rule {i + 1}</legend>
                <label>
                  Show field
                  <select
                    value={rule.target}
                    onChange={(e) =>
                      update({
                        visibility: r.visibility.map((v, n) =>
                          n === i ? { ...v, target: e.target.value } : v,
                        ),
                      })
                    }
                  >
                    {doc.fields
                      .filter((f) => f.id !== r.quantity)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                  </select>
                </label>
                {condition(rule.when, (when) =>
                  update({
                    visibility: r.visibility.map((v, n) =>
                      n === i ? { ...v, when } : v,
                    ),
                  }),
                )}
                <button
                  onClick={() =>
                    update({
                      visibility: r.visibility.filter((_, n) => n !== i),
                    })
                  }
                >
                  Remove visibility rule
                </button>
              </fieldset>
            ))}
            <button
              disabled={doc.fields.length < 2 || r.visibility.length >= 40}
              onClick={() =>
                update({
                  visibility: [
                    ...r.visibility,
                    {
                      target: doc.fields.find((f) => f.id !== r.quantity)!.id,
                      when: first,
                    },
                  ],
                })
              }
            >
              Add visibility rule
            </button>
          </section>
          <section className="panel lib-card">
            <h2>Decision result</h2>
            <label>
              <input
                type="checkbox"
                checked={!!r.decision}
                onChange={(e) =>
                  update({
                    decision: e.target.checked
                      ? { when: first, yes: "Eligible", no: "Not eligible" }
                      : undefined,
                  })
                }
              />
              Use a decision result
            </label>
            {r.decision && (
              <>
                {condition(r.decision.when, (when) =>
                  update({ decision: { ...r.decision!, when } }),
                )}
                {(["yes", "no"] as const).map((key) => (
                  <label key={key}>
                    {key === "yes" ? "Matching result" : "Otherwise"}
                    <input
                      maxLength={160}
                      value={r.decision![key]}
                      onChange={(e) =>
                        update({
                          decision: { ...r.decision!, [key]: e.target.value },
                        })
                      }
                    />
                  </label>
                ))}
              </>
            )}
          </section>
        </>
      )}
      {tab === "Lookup table" && (
        <section className="panel lib-card">
          <h2>Conditional prices</h2>
          <p>
            The first matching row supplies the rate and fee. Unmatched inputs
            use the default price.
          </p>
          {r.prices.map((p, i) => (
            <fieldset key={i}>
              <legend>Price row {i + 1}</legend>
              {condition(p.when, (when) =>
                update({
                  prices: r.prices.map((v, n) =>
                    n === i ? { ...v, when } : v,
                  ),
                }),
              )}
              <label>
                <input
                  type="checkbox"
                  checked={!!p.and}
                  onChange={(e) =>
                    update({
                      prices: r.prices.map((v, n) =>
                        n === i
                          ? { ...v, and: e.target.checked ? first : undefined }
                          : v,
                      ),
                    })
                  }
                />
                Match a second field
              </label>
              {p.and &&
                condition(p.and, (and) =>
                  update({
                    prices: r.prices.map((v, n) =>
                      n === i ? { ...v, and } : v,
                    ),
                  }),
                )}
              {(["rate", "fee"] as const).map((key) => (
                <label key={key}>
                  {key === "rate" ? "Row rate" : "Row fee"}
                  <input
                    maxLength={9}
                    value={p[key]}
                    onChange={(e) =>
                      update({
                        prices: r.prices.map((v, n) =>
                          n === i ? { ...v, [key]: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <button
                onClick={() =>
                  update({ prices: r.prices.filter((_, n) => n !== i) })
                }
              >
                Remove price row
              </button>
            </fieldset>
          ))}
          <button
            disabled={r.prices.length >= 100}
            onClick={() =>
              update({
                prices: [
                  ...r.prices,
                  { when: first, rate: r.rate, fee: r.fee },
                ],
              })
            }
          >
            Add price row
          </button>
        </section>
      )}
      {tab === "Test rules" && (
        <section className="panel lib-card">
          <h2>Sample inputs</h2>
          {doc.fields.map((f) => (
            <label key={f.id}>
              {f.label}
              <input
                value={values[f.id] ?? ""}
                onChange={(e) => input({ ...values, [f.id]: e.target.value })}
              />
            </label>
          ))}
          <output aria-live="polite">
            {evaluate(r, doc, values, tool.currency ?? "USD")}
          </output>
        </section>
      )}
    </main>
  );
}
