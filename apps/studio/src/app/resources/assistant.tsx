"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Check, X } from "lucide-react";
import { Dropdown } from "../dropdown";
import { templates, initial, valid, type Workspace } from "../model";
type Proposal = {
  name: string;
  rate: string;
  fee: string;
  template: number;
  explanation: string;
};
export function proposal(value: unknown): Proposal {
  if (!value || typeof value !== "object")
    throw Error("The assistant returned an unreadable proposal.");
  const p = value as Record<string, unknown>;
  if (
    typeof p.name !== "string" ||
    !p.name.trim() ||
    p.name.length > 64 ||
    typeof p.rate !== "string" ||
    typeof p.fee !== "string" ||
    !Number.isInteger(p.template) ||
    typeof p.template !== "number" ||
    !templates[p.template] ||
    typeof p.explanation !== "string" ||
    p.explanation.length > 2000 ||
    !valid({
      ...initial,
      name: p.name,
      rate: p.rate,
      fee: p.fee,
      template: p.template,
    })
  )
    throw Error(
      "The proposal needs a valid name, template, rate and fee. Try again.",
    );
  return {
    name: p.name,
    rate: p.rate,
    fee: p.fee,
    template: p.template,
    explanation: p.explanation,
  };
}
export function Assistant({
  data,
  save,
}: {
  data: Workspace;
  save: (d: Workspace) => boolean;
}) {
  const [prompt, setPrompt] = useState(""),
    [target, setTarget] = useState("New tool"),
    [result, setResult] = useState<Proposal>(),
    [question, ask] = useState(""),
    [answer, setAnswer] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [approved, approve] = useState(false),
    [status, notify] = useState("");
  const request = useRef<AbortController | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const eligible = data.tools.filter(
    (t) => !t.archived && !t.rules && !t.builder,
  );
  function clear() {
    request.current?.abort();
    request.current = null;
    if (timer.current) clearTimeout(timer.current);
    wait(false);
    setResult(undefined);
    ask("");
    setAnswer("");
    approve(false);
    warn("");
    notify("");
  }
  async function generate() {
    if (!prompt.trim() || busy) return;
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    warn("");
    setResult(undefined);
    approve(false);
    notify("");
    const timeout = setTimeout(() => controller.abort(), 30000);
    timer.current = timeout;
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          answer,
          tool:
            target === "New tool"
              ? null
              : eligible.find((t) => t.id === target),
        }),
        signal: controller.signal,
      });
      if (response.status === 429)
        throw Error("The request limit was reached. Try again later.");
      if (response.status === 401)
        throw Error("Sign in again to use the assistant.");
      if (!response.ok)
        throw Error(
          "The AI service is awaiting connection. Your prompt is ready to retry.",
        );
      const text = await response.text();
      if (text.length > 12000)
        throw Error("The response is too large to review.");
      if (request.current !== controller || controller.signal.aborted) return;
      const body: unknown = JSON.parse(text);
      if (
        body &&
        typeof body === "object" &&
        "question" in body &&
        typeof body.question === "string" &&
        body.question.length <= 500
      ) {
        ask(body.question);
        setAnswer("");
        return;
      }
      setResult(proposal(body));
      ask("");
    } catch (e) {
      if (request.current === controller)
        warn(
          controller.signal.aborted
            ? "The request timed out. Try again."
            : e instanceof Error
              ? e.message
              : "Couldn’t create a proposal.",
        );
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        wait(false);
        request.current = null;
      }
    }
  }
  return (
    <section className="panel lib-card">
      <Sparkles />
      <h2>AI creation assistant</h2>
      <p>
        Describe a tool or a change, then review its proposed configuration.
      </p>
      <p>
        AI usage and credit balance will be available when your account is
        connected.
      </p>
      <Dropdown
        label="Change target"
        value={
          target === "New tool"
            ? target
            : eligible.find((t) => t.id === target)?.name + " · " + target
        }
        options={["New tool", ...eligible.map((t) => t.name + " · " + t.id)]}
        onChange={(v) => {
          clear();
          setTarget(v === "New tool" ? v : v.slice(v.lastIndexOf(" · ") + 3));
        }}
      />
      <label>
        Your request
        <textarea
          maxLength={4000}
          value={prompt}
          disabled={busy}
          onChange={(e) => {
            setPrompt(e.target.value);
            setResult(undefined);
            approve(false);
          }}
          placeholder="Create a printing quote using a per-copy rate and a fixed setup fee."
        />
      </label>
      <button
        className="secondary"
        disabled={busy}
        onClick={() => {
          setPrompt(
            "Suggest a quantity × rate + fixed fee pricing setup. Ask me for any missing prices.",
          );
          setResult(undefined);
          approve(false);
        }}
      >
        Suggest a pricing formula
      </button>
      {question && (
        <label>
          {question}
          <input
            value={answer}
            maxLength={500}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </label>
      )}
      <div className="lib-actions">
        <button
          className="primary"
          disabled={busy || !prompt.trim() || (!!question && !answer.trim())}
          onClick={generate}
        >
          {busy
            ? "Generating proposal…"
            : error
              ? "Retry generation"
              : "Generate proposal"}
        </button>
        {busy && (
          <button
            onClick={() => {
              clear();
              notify("Generation cancelled.");
            }}
          >
            Cancel generation
          </button>
        )}
      </div>
      {busy && <p role="status">Preparing your proposal…</p>}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      {result && (
        <fieldset>
          <legend>Review proposed configuration</legend>
          <h3>{result.name}</h3>
          <p>{result.explanation}</p>
          <dl>
            <dt>Template</dt>
            <dd>{templates[result.template].title}</dd>
            <dt>Unit rate</dt>
            <dd>{result.rate}</dd>
            <dt>Fixed fee</dt>
            <dd>{result.fee}</dd>
          </dl>
          <label>
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I reviewed the proposed values.
          </label>
          <div className="lib-actions">
            <button
              className="primary"
              disabled={!approved}
              onClick={() => {
                const existing = data.tools.find((t) => t.id === target);
                if (target !== "New tool" && !existing) {
                  warn("The selected tool no longer exists.");
                  return;
                }
                const now = new Date().toISOString();
                const next = {
                  ...(existing ?? {
                    ...initial,
                    id: crypto.randomUUID(),
                    business: data.business,
                    industry: data.industry,
                    live: false,
                    views: 0,
                    leads: 0,
                  }),
                  name: result.name,
                  template: result.template,
                  rate: result.rate,
                  fee: result.fee,
                  savedAt: now,
                  rateSource: undefined,
                  history: existing
                    ? [
                        {
                          name: existing.name,
                          rate: existing.rate,
                          fee: existing.fee,
                          at: existing.savedAt ?? "",
                        },
                        ...(existing.history ?? []),
                      ]
                    : [],
                };
                if (
                  save({
                    ...data,
                    tools: existing
                      ? data.tools.map((t) => (t.id === existing.id ? next : t))
                      : [next, ...data.tools],
                  })
                ) {
                  setResult(undefined);
                  notify("Proposal saved as a draft.");
                }
              }}
            >
              <Check />
              Accept proposal
            </button>
            <button
              onClick={() => {
                setResult(undefined);
                approve(false);
                notify("Proposal rejected.");
              }}
            >
              <X />
              Reject
            </button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
