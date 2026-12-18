"use client";
import { RateBinding } from "../../resources/binding";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Brand, Test, useWorkspace } from "../../shared";
import { valid } from "../../model";
import "../../library/library.css";
export default function Detail() {
  const { data, save, error, fallback } = useWorkspace(),
    router = useRouter();
  const [message, notify] = useState("");
  if (!data || error) return fallback;
  const id = new URLSearchParams(location.search).get("id");
  const tool = data.tools.find((t) => t.id === id);
  if (!tool)
    return (
      <main className="lib">
        <h1>Tool unavailable</h1>
        <Link href="/tools">Back to My tools</Link>
      </main>
    );
  return (
    <main className="lib">
      <Brand />
      <nav>
        <Link href="/tools">My tools</Link>
        <Link href={"/publishing?id=" + encodeURIComponent(tool.id)}>
          Review and publish
        </Link>
        <Link href="/library">Template library</Link>
        <Link href={"/rules?id=" + encodeURIComponent(tool.id)}>
          Rules and pricing
        </Link>
        {!tool.archived && (
          <Link href={"/builder?id=" + encodeURIComponent(tool.id)}>
            Visual builder
          </Link>
        )}
        {!tool.archived && (
          <Link href={"/customer?id=" + encodeURIComponent(tool.id)}>
            Customer widget
          </Link>
        )}
      </nav>
      <div className="lib-head">
        <div>
          <small>{tool.archived ? "Archived" : "Draft"}</small>
          <h1>{tool.name}</h1>
        </div>
        <button
          className="secondary"
          onClick={() => {
            const copy = {
              ...tool,
              id: crypto.randomUUID(),
              name: tool.name.slice(0, 57) + " (copy)",
              archived: false,
              history: [],
              publication: undefined,
              savedAt: new Date().toISOString(),
            };
            if (save({ ...data, tools: [copy, ...data.tools] }))
              router.push("/tools");
          }}
        >
          Duplicate tool
        </button>
      </div>
      <div className="lib-grid">
        <form
          className="panel lib-card"
          key={tool.id}
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const next = {
              ...tool,
              name: String(fields.get("name")).trim(),
              rate: String(fields.get("rate")).trim(),
              fee: String(fields.get("fee") ?? "0").trim(),
              savedAt: new Date().toISOString(),
            };
            if (tool.archived) return;
            if (!valid(next)) {
              notify("Check the name, rate and fee.");
              return;
            }
            next.history = [
              {
                name: tool.name,
                rate: tool.rate,
                fee: tool.fee,
                at: tool.savedAt ?? "",
              },
              ...(tool.history ?? []),
            ];
            if (
              save({
                ...data,
                tools: data.tools.map((t) => (t.id === id ? next : t)),
              })
            )
              notify("Changes saved.");
          }}
        >
          <h2>Edit tool</h2>
          <label>
            Tool name
            <input
              required
              name="name"
              maxLength={64}
              defaultValue={tool.name}
            />
          </label>
          <label>
            {tool.template === 3 || tool.template === 4
              ? "Threshold"
              : "Rate per unit"}
            <input
              required
              name="rate"
              defaultValue={tool.rate}
              inputMode="decimal"
            />
          </label>
          {tool.template !== 3 && tool.template !== 4 && (
            <label>
              Fixed fee
              <input name="fee" defaultValue={tool.fee} inputMode="decimal" />
            </label>
          )}
          <button className="primary" disabled={tool.archived}>
            Save changes
          </button>
          <p role="status">{message}</p>
        </form>
        <div className="panel lib-card">
          <Test draft={tool} />
        </div>
      </div>
      <section className="panel lib-card">
        <RateBinding tool={tool} data={data} save={save} />
        <h2>Version history</h2>
        {tool.history?.length ? (
          <ol>
            {tool.history.map((v, i) => (
              <li key={i}>
                {v.name} · Rate {v.rate} · Fee {v.fee}
                {v.at && " · " + new Date(v.at).toLocaleDateString()}
              </li>
            ))}
          </ol>
        ) : (
          <p>Previous versions appear after your first edit.</p>
        )}
      </section>
      <section className="panel lib-card">
        <h2>Publishing and analytics</h2>
        <p>
          This draft is stored on this device. Public publishing and visitor
          reporting require a connected workspace service.
        </p>
      </section>
    </main>
  );
}
