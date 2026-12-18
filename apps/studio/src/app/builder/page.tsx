"use client";
import { validate } from "../rules/engine";
import { useState } from "react";
import Link from "next/link";
import { Undo2, Redo2, GripVertical, Layers } from "lucide-react";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import type { Tool } from "../model";
import {
  initialDocument,
  newField,
  validDocument,
  type Document,
  type Field,
} from "./document";
import { Preview } from "./preview";
import "../library/library.css";
import "./studio.css";
export default function Builder() {
  const { data, save, error, fallback } = useWorkspace();
  if (!data || error) return fallback;
  const id = new URLSearchParams(location.search).get("id"),
    tool = data.tools.find((t) => t.id === id);
  if (!tool || tool.archived || (tool.builder && !validDocument(tool.builder)))
    return (
      <main className="lib">
        <h1>Builder unavailable</h1>
        <Link href="/tools">Return to My tools</Link>
      </main>
    );
  return (
    <Editor
      key={tool.id}
      tool={tool}
      persist={(builder) =>
        save({
          ...data,
          tools: data.tools.map((t) =>
            t.id === id
              ? { ...t, builder, savedAt: new Date().toISOString() }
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
  persist: (doc: Document) => boolean;
}) {
  const d = tool.builder ?? initialDocument(tool.name);
  const [past, remember] = useState<Document[]>([]),
    [future, forward] = useState<Document[]>([]),
    [step, go] = useState(1),
    [selected, select] = useState("quantity"),
    [device, size] = useState("Desktop"),
    [preview, simulate] = useState(false);
  const current = d.fields.find((f) => f.id === selected && f.step === step);
  const [warning, warn] = useState("");
  function write(next: Document) {
    const error = tool.rules ? validate(tool.rules, next) : "";
    warn(error);
    if (error) return false;
    return (
      validDocument(next) && persist({ ...next, revision: d.revision + 1 })
    );
  }
  function edit(next: Document) {
    if (write(next)) {
      remember([...past.slice(-39), d]);
      forward([]);
    }
  }
  function patch(change: Partial<Document>) {
    edit({ ...d, ...change });
  }
  function field(change: Partial<Field>) {
    patch({
      fields: d.fields.map((f) =>
        f.id === selected ? { ...f, ...change } : f,
      ),
    });
  }
  function reorder(source: string, target: string) {
    const from = d.fields.findIndex((f) => f.id === source && f.step === step),
      to = d.fields.findIndex((f) => f.id === target && f.step === step);
    if (from < 0 || to < 0 || from === to) return;
    const fields = [...d.fields];
    fields.splice(to, 0, fields.splice(from, 1)[0]);
    patch({ fields });
  }
  const visible = d.fields.filter((f) => f.step === step);
  function history(back: boolean) {
    const stack = back ? past : future,
      next = stack.at(-1);
    if (!next || !write(next)) return;
    if (back) {
      remember(past.slice(0, -1));
      forward([...future, d]);
    } else {
      remember([...past, d]);
      forward(future.slice(0, -1));
    }
    go(Math.min(step, next.steps));
  }
  return (
    <main className="lib vb">
      {warning && <p role="alert">{warning}</p>}
      <Brand />
      <nav>
        <Link href={"/tools/detail?id=" + encodeURIComponent(tool.id)}>
          Back to {tool.name}
        </Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Visual builder</small>
          <h1>{tool.name}</h1>
          <p role="status">
            {d.revision
              ? "Saved on device · Revision " + d.revision
              : "Ready to edit"}
          </p>
        </div>
        <div className="lib-actions">
          <button
            aria-label="Undo"
            disabled={!past.length}
            onClick={() => history(true)}
          >
            <Undo2 />
          </button>
          <button
            aria-label="Redo"
            disabled={!future.length}
            onClick={() => history(false)}
          >
            <Redo2 />
          </button>
          <button className="primary" onClick={() => simulate(!preview)}>
            {preview ? "Edit layout" : "Test as customer"}
          </button>
        </div>
      </div>
      {preview ? (
        <section className="panel lib-card">
          <Dropdown
            label="Preview size"
            value={device}
            options={["Desktop", "Tablet", "Mobile"]}
            onChange={size}
          />
          <div
            className="vb-preview"
            style={{
              maxWidth: { Desktop: 960, Tablet: 680, Mobile: 360 }[device],
            }}
          >
            <Preview doc={d} tool={tool} />
          </div>
        </section>
      ) : (
        <div className="vb-layout">
          <aside className="panel lib-card">
            <h2>Components</h2>
            {(["Short text", "Number", "Choice"] as const).map((kind) => (
              <button
                key={kind}
                disabled={d.fields.length >= 40}
                onClick={() => {
                  const f = newField(kind, step);
                  patch({ fields: [...d.fields, f] });
                  select(f.id);
                }}
              >
                + {kind}
              </button>
            ))}
            <hr />
            <h2>Steps</h2>
            {Array.from({ length: d.steps }, (_, i) => (
              <button
                key={i}
                aria-pressed={step === i + 1}
                onClick={() => go(i + 1)}
              >
                Step {i + 1}
              </button>
            ))}
            <button
              disabled={d.steps >= 8}
              onClick={() => {
                patch({ steps: d.steps + 1 });
                go(d.steps + 1);
              }}
            >
              Add step
            </button>
            {d.steps > 1 && !visible.length && step === d.steps && (
              <button
                onClick={() => {
                  patch({ steps: d.steps - 1 });
                  go(step - 1);
                }}
              >
                Remove empty step
              </button>
            )}
          </aside>
          <section className="panel lib-card vb-canvas">
            <Layers />
            <h2>Step {step} layout</h2>
            {!visible.length && <p>Add a component to this step.</p>}
            {visible.map((f, i) => (
              <div
                key={f.id}
                className="vb-row"
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", f.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  reorder(e.dataTransfer.getData("text/plain"), f.id);
                }}
              >
                <button
                  aria-pressed={selected === f.id}
                  onClick={() => select(f.id)}
                >
                  <GripVertical />
                  {f.label || f.kind}
                </button>
                <button
                  aria-label={"Move " + f.label + " up"}
                  disabled={!i}
                  onClick={() => reorder(f.id, visible[i - 1].id)}
                >
                  ↑
                </button>
                <button
                  aria-label={"Move " + f.label + " down"}
                  disabled={i === visible.length - 1}
                  onClick={() => reorder(f.id, visible[i + 1].id)}
                >
                  ↓
                </button>
              </div>
            ))}
          </section>
          <aside className="panel lib-card">
            <h2>Inspector</h2>
            {current && (
              <>
                <label>
                  Field label
                  <input
                    maxLength={64}
                    value={current.label}
                    onChange={(e) => field({ label: e.target.value })}
                  />
                </label>
                {current.kind === "Choice" && (
                  <label>
                    Options, separated by commas
                    <input
                      maxLength={200}
                      value={current.choices}
                      onChange={(e) => field({ choices: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={current.required || current.kind === "Quantity"}
                    disabled={current.kind === "Quantity"}
                    onChange={(e) => field({ required: e.target.checked })}
                  />
                  Required
                </label>
                <Dropdown
                  label="Field step"
                  options={Array.from({ length: d.steps }, (_, i) =>
                    String(i + 1),
                  )}
                  value={String(step)}
                  onChange={(v) => {
                    field({ step: Number(v) });
                    go(Number(v));
                  }}
                />
                {current.kind !== "Quantity" && (
                  <button
                    onClick={() =>
                      patch({
                        fields: d.fields.filter((f) => f.id !== selected),
                      })
                    }
                  >
                    Remove field
                  </button>
                )}
              </>
            )}
            <hr />
            <h2>Brand and result</h2>
            <label>
              Form title
              <input
                maxLength={80}
                value={d.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <label>
              Accent color
              <input
                type="color"
                value={d.color}
                onChange={(e) => patch({ color: e.target.value })}
              />
            </label>
            <label>
              Result heading
              <input
                maxLength={80}
                value={d.resultTitle}
                onChange={(e) => patch({ resultTitle: e.target.value })}
              />
            </label>
            <details>
              <summary>Advanced settings</summary>
              <label>
                <input
                  type="checkbox"
                  checked={d.progress}
                  onChange={(e) => patch({ progress: e.target.checked })}
                />
                Show step progress
              </label>
            </details>
          </aside>
        </div>
      )}
    </main>
  );
}
