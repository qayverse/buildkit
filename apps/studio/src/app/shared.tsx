"use client";
import { Preview } from "./builder/preview";
import { initialDocument } from "./builder/document";
import type { Tool } from "./model";
import { useState } from "react";
import { Field } from "./controls";
import Link from "next/link";
import { Layers } from "lucide-react";
import { type Draft, result, templates } from "./model";
export function Brand() {
  return (
    <Link href="/" className="logo">
      <Layers size={29} strokeWidth={3} />
      BuildKit
    </Link>
  );
}
export function Test({
  draft,
}: {
  draft: Draft & Partial<Pick<Tool, "rules" | "builder">>;
}) {
  if (draft.rules || draft.builder)
    return (
      <Preview
        doc={draft.builder ?? initialDocument(draft.name)}
        tool={{ ...draft, id: "simulation", live: false, views: 0, leads: 0 }}
      />
    );
  return <BasicTest draft={draft} />;
}
function BasicTest({ draft }: { draft: Draft }) {
  const [qty, set] = useState("100");
  return (
    <section className="test">
      <small>Customer simulation</small>
      <h2>{draft.name}</h2>
      <Field
        label={
          draft.template === 3
            ? "Budget (" + (draft.currency ?? "USD") + ")"
            : "Quantity (" + templates[draft.template].unit + ")"
        }
        value={qty}
        maxLength={7}
        inputMode="numeric"
        onChange={(e) => set(e.target.value)}
      />
      <output aria-live="polite">{result(draft, qty)}</output>
    </section>
  );
}
