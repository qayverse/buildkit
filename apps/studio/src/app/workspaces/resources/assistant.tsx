"use client";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { Button } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, reason, Failure } from "../../onboarding/store";
type Question = {
  id: string;
  prompt: string;
  type: string;
  required: boolean;
  options?: { value: string; label: string }[];
};
type Proposal = {
  recommendedTitle?: string;
  sourceRevision?: number;
  draftConfig?: Record<string, unknown>;
  proposedConfig?: Record<string, unknown>;
  diffSummary?: string[];
  clarificationQuestions?: Question[];
};
export function ConnectedAssistant({
  workspace,
  tool,
  onApplied,
}: {
  workspace: string;
  tool?: string;
  onApplied?: () => void;
}) {
  const [prompt, setPrompt] = useState(""),
    [currency, setCurrency] = useState("USD"),
    [answers, answer] = useState<Record<string, string>>({}),
    [proposal, propose] = useState<Proposal>(),
    [approved, approve] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [created, setCreated] = useState("");
  const [consent, consentToCredit] = useState(false);
  const [basis, setBasis] = useState("");
  const currentBasis = JSON.stringify([
    prompt,
    currency,
    answers,
    workspace,
    tool,
  ]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const config = proposal?.draftConfig ?? proposal?.proposedConfig;
  const pricing =
    config?.pricing && typeof config.pricing === "object"
      ? config.pricing
      : undefined;
  const labels = Array.isArray(config?.fields)
    ? config.fields.flatMap((field) =>
        typeof field?.label === "string" ? [field.label] : [],
      )
    : [];
  async function generate() {
    if (busy || request.current || !consent) return;
    consentToCredit(false);
    propose(undefined);
    wait(true);
    warn("");
    approve(false);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(
        "/api/workspaces/" +
          workspace +
          "/ai/" +
          (tool ? "propose-edit" : "generate-draft"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            tool
              ? { widgetId: tool, instruction: prompt }
              : { prompt, currency, answers },
          ),
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Failure(response.status);
      const result = await response.json();
      if (!controller.signal.aborted) {
        setBasis(currentBasis);
        propose(result);
      }
    } catch (error) {
      warn(
        error instanceof Failure && error.status === 503
          ? "The assistant is unavailable. Your tools are unchanged. You can still start with a template."
          : error instanceof DOMException && error.name === "AbortError"
            ? "Generation cancelled."
            : reason(error),
      );
    } finally {
      if (request.current === controller) {
        request.current = null;
        wait(false);
      }
    }
  }
  async function apply() {
    if (!config || !approved || busy || basis !== currentBasis || created)
      return;
    wait(true);
    warn("");
    try {
      if (tool) {
        const current = await api<{ revision: number }>(
          "/" + workspace + "/widgets/" + tool,
        );
        if (current.revision !== proposal?.sourceRevision)
          throw new Failure(409);
        await api(
          "/" + workspace + "/widgets/" + tool + "/draft",
          "PATCH",
          config,
          current.revision,
        );
        onApplied?.();
      } else {
        const result = await api<{ id: string }>(
          "/" + workspace + "/widgets",
          "POST",
          {
            source: "prompt",
            name: proposal?.recommendedTitle ?? "Assisted draft",
            slug: "assisted-" + crypto.randomUUID(),
            config,
          },
        );
        setCreated(result.id);
      }
      propose(undefined);
      approve(false);
    } catch (error) {
      warn(reason(error));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel lib-card">
      <small>Assisted authoring</small>
      <h2>
        {tool ? "Propose a change" : "Start with your business knowledge"}
      </h2>
      <p>
        Describe confirmed business facts and prices. Review every generated
        rule before saving a private draft.
      </p>
      <label>
        {tool ? "Change instructions" : "Describe your tool"}
        <textarea
          rows={5}
          disabled={busy}
          placeholder="I print flyers. I charge $0.20 per copy and $10 per order. Ask how many copies the customer needs."
          maxLength={2000}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            answer({});
            propose(undefined);
            approve(false);
            consentToCredit(false);
          }}
        />
      </label>
      {!tool && (
        <label>
          Draft currency
          <input
            value={currency}
            maxLength={3}
            disabled={busy}
            onChange={(e) => {
              approve(false);
              consentToCredit(false);
              setCurrency(e.target.value.toUpperCase());
            }}
          />
        </label>
      )}
      {proposal?.clarificationQuestions?.map((question) => (
        <label key={question.id}>
          {question.prompt}
          {question.type === "boolean" || question.type === "select" ? (
            <Dropdown
              label={question.prompt}
              value={answers[question.id] ?? ""}
              options={
                question.options?.map((option) => option.value) ?? [
                  "true",
                  "false",
                ]
              }
              onChange={(value) => {
                approve(false);
                consentToCredit(false);
                answer({ ...answers, [question.id]: value });
              }}
            />
          ) : (
            <input
              required={question.required}
              type={question.type === "number" ? "number" : "text"}
              value={answers[question.id] ?? ""}
              onChange={(e) => {
                approve(false);
                consentToCredit(false);
                answer({ ...answers, [question.id]: e.target.value });
              }}
            />
          )}
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          checked={consent}
          disabled={busy || !!created}
          onChange={(e) => consentToCredit(e.target.checked)}
        />
        Use one AI credit for this proposal. Each refinement uses another
        credit. Leave out private customer details.
      </label>
      <div className="lib-actions">
        <Button
          disabled={
            busy ||
            !consent ||
            !!created ||
            prompt.trim().length < 10 ||
            !/^[A-Z]{3}$/.test(currency)
          }
          onClick={generate}
        >
          {busy
            ? "Preparing proposal…"
            : proposal
              ? "Refine proposal"
              : "Generate proposal"}
        </Button>
        {busy && (
          <Button onClick={() => request.current?.abort()}>
            Cancel generation
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {config && basis !== currentBasis && (
        <p role="status">
          Your answers changed. Refine the proposal to review the new details.
        </p>
      )}
      {config && basis === currentBasis && !created && (
        <section>
          <h3>{proposal?.recommendedTitle ?? "Review proposed changes"}</h3>
          {proposal?.diffSummary?.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <dl>
            <dt>Currency</dt>
            <dd>{String(config.currency ?? currency)}</dd>
            <dt>Customer questions</dt>
            <dd>
              {labels.join(" · ") ||
                "No questions yet. Review this in the builder."}
            </dd>
            <dt>How the estimate works</dt>
            <dd>
              {pricing &&
              "mode" in pricing &&
              pricing.mode === "per_unit" &&
              "unitRate" in pricing
                ? "Quantity × " +
                  String(pricing.unitRate) +
                  " plus " +
                  String("baseFee" in pricing ? pricing.baseFee : 0) +
                  " per order."
                : "Review the calculation and test a typical order before publishing."}
            </dd>
            <dt>Advanced</dt>
            <dd>
              <details>
                <summary>Review calculation details</summary>
                <pre
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {JSON.stringify(pricing, null, 2)}
                </pre>
              </details>
            </dd>
          </dl>
          <p>
            Save this proposal as a draft, then use the visual builder to review
            questions, calculations, consent and boundary cases.
          </p>
          <label>
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I checked every price and rule against my own records. This saves a
            private draft only.
          </label>
          <Button
            disabled={
              busy ||
              !approved ||
              proposal?.clarificationQuestions?.some(
                (q) => q.required && !answers[q.id]?.trim(),
              )
            }
            onClick={apply}
          >
            Save reviewed draft
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              propose(undefined);
              approve(false);
            }}
          >
            Discard proposal
          </Button>
        </section>
      )}
      {created && (
        <p role="status">
          Draft saved.{" "}
          <Link
            href={
              "/workspaces/builder?workspace=" + workspace + "&tool=" + created
            }
          >
            Open your draft
          </Link>
        </p>
      )}
    </section>
  );
}
