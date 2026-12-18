"use client";
import { Preview } from "./builder/preview";
import { initialDocument } from "./builder/document";
import type { Tool } from "./model";
import { useEffect, useState } from "react";
import { Button, State, Skeleton, Field } from "./controls";
import Link from "next/link";
import { Layers, RotateCw } from "lucide-react";
import {
  type Draft,
  type Workspace,
  readWorkspace,
  result,
  storageKey,
  templates,
} from "./model";
export function Brand() {
  return (
    <Link href="/" className="logo">
      <Layers size={29} strokeWidth={3} />
      BuildKit
    </Link>
  );
}
export function useWorkspace() {
  const [data, set] = useState<Workspace>();
  const [error, fail] = useState(false);
  useEffect(() => {
    function load() {
      try {
        set(readWorkspace());
      } catch {
        fail(true);
      }
    }
    load();
    function changed(e: StorageEvent) {
      if (e.key === storageKey || !e.key) fail(true);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function save(next: Workspace) {
    try {
      if (JSON.stringify(data) !== JSON.stringify(readWorkspace()))
        throw Error();
      localStorage.setItem(storageKey, JSON.stringify(next));
      set(next);
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  const fallback = error ? (
    <main>
      <State
        failed
        title="Workspace unavailable"
        detail="Another tab changed this workspace or browser storage is unavailable. Reload to try again."
      >
        <Button onClick={() => location.reload()}>
          <RotateCw />
          Reload
        </Button>
      </State>
    </main>
  ) : (
    <main>
      <Skeleton />
    </main>
  );
  return { data, save, error, fallback };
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
