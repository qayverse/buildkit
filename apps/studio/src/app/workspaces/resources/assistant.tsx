"use client";
import { useRef, useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import type { Config } from "../builder/page-types";
import "./assistant.css";
import { UnitStarter } from "../tools/unit-starter";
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
  proposedConfig?: Config;
  example?: { answers: string[]; result: string } | null;
  remainingCredits?: number | null;
  diffSummary?: string[];
  clarificationQuestions?: Question[];
};
export function ConnectedAssistant({
  workspace,
  tool,
  onApplied,
  revision,
  original,
}: {
  workspace: string;
  tool?: string;
  revision?: number;
  original?: Config;
  onApplied?: (config: Config) => void;
}) {
  const promptInput = useRef<HTMLTextAreaElement>(null);
  const [prompt, setPrompt] = useState(""),
    [currency, setCurrency] = useState("USD"),
    [answers, answer] = useState<Record<string, string>>({}),
    [proposal, propose] = useState<Proposal>(),
    [approved, approve] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [created, setCreated] = useState("");
  const [facts, setFacts] = useState("");
  const [consent, consentToCredit] = useState(false);
  const [basis, setBasis] = useState("");
  const currentBasis = JSON.stringify([
    prompt,
    currency,
    answers,
    facts,
    revision,
    workspace,
    tool,
  ]);
  const manualSlug = useRef("");
  const slug = useRef("");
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
  const needsFacts = !tool && !/\d/.test(prompt);
  const missing =
    (needsFacts && !facts.trim()) ||
    proposal?.clarificationQuestions?.some(
      (q) => q.required && !answers[q.id]?.trim(),
    );
  const unresolved = proposal?.clarificationQuestions?.some((q) => q.required);
  const changed =
    original && config
      ? Object.entries({
          Questions: "fields",
          Prices: "pricing",
          Rules: "decisionRules",
          Rates: "derivedVariables",
          Results: "results",
          Appearance: "branding",
          "Manual settings": "manual",
          Currency: "currency",
          "Input checks": "validationRules",
        })
          .filter(
            ([, key]) =>
              JSON.stringify(original[key]) !== JSON.stringify(config[key]),
          )
          .map(([label]) => label)
      : [];
  async function generate() {
    if (busy || request.current || !consent || missing) return;
    consentToCredit(false);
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
              ? { widgetId: tool, instruction: prompt, answers }
              : {
                  prompt,
                  currency,
                  answers: {
                    ...answers,
                    ...(needsFacts ? { businessFacts: facts } : {}),
                  },
                },
          ),
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Failure(response.status);
      const result = await response.json();
      if (!controller.signal.aborted) {
        slug.current = "assisted-" + crypto.randomUUID();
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
  async function saveWithoutCredit(
    name: string,
    config: Record<string, unknown>,
  ) {
    if (busy || created) return;
    wait(true);
    warn("");
    manualSlug.current ||= "custom-" + crypto.randomUUID();
    try {
      const saved = await api<{ id: string }>(
        "/" + workspace + "/widgets",
        "POST",
        { source: "blank", name, config, slug: manualSlug.current },
      );
      setCreated(saved.id);
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  async function apply() {
    if (
      missing ||
      unresolved ||
      !config ||
      !approved ||
      busy ||
      basis !== currentBasis ||
      created
    )
      return;
    wait(true);
    warn("");
    try {
      if (tool) {
        const current = await api<{ revision: number }>(
          "/" + workspace + "/widgets/" + tool,
        );
        if (
          !proposal?.proposedConfig ||
          !onApplied ||
          current.revision !== revision ||
          current.revision !== proposal.sourceRevision
        )
          throw new Failure(409);
        onApplied(proposal.proposedConfig);
      } else {
        const result = await api<{ id: string }>(
          "/" + workspace + "/widgets",
          "POST",
          {
            source: "prompt",
            name: proposal?.recommendedTitle ?? "Assisted draft",
            slug: slug.current,
            config,
          },
        );
        setCreated(result.id);
      }
      propose(undefined);
      approve(false);
    } catch (error) {
      warn(
        error instanceof Failure && error.status === 409
          ? "The draft changed. Reload the latest saved version before asking again."
          : reason(error),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel lib-card assisted-editor">
      <small>
        <Sparkles size={16} aria-hidden /> AI assistant
      </small>
      <h2>{tool ? "Propose a change" : "Describe a tool"}</h2>
      <p>
        {tool
          ? "Describe the change you want to try. Review it in Live preview before saving."
          : "Tell us what you sell and how you charge. Try an example, then replace the sample prices with your own."}
      </p>
      <label>
        {tool ? "Change instructions" : "Describe your tool"}
        <textarea
          ref={promptInput}
          aria-label={tool ? "Change instructions" : "Describe your tool"}
          rows={3}
          disabled={busy}
          placeholder={
            tool
              ? "Change my setup fee to 15 and keep the price per copy."
              : "I print flyers. I charge $0.20 per copy and $10 per order. Ask how many copies the customer needs."
          }
          maxLength={tool ? 1000 : 2000}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setFacts("");
            answer({});
            propose(undefined);
            approve(false);
            consentToCredit(false);
          }}
        />
      </label>
      {!tool && !created && !prompt && (
        <div className="assistant-examples">
          <span>Try an example</span>
          {[
            [
              "Printing",
              "Quote a print run at 0.20 per copy plus a 10 setup fee per order.",
            ],
            [
              "Catering",
              "Ask for the guest count. Charge 25 per guest and 150 for delivery.",
            ],
            [
              "Cleaning",
              "Estimate cleaning at 32 per hour with a minimum of 2 hours.",
            ],
          ].map(([name, text]) => (
            <button
              type="button"
              key={name}
              disabled={busy}
              onClick={() => {
                setPrompt(text);
                promptInput.current?.focus();
                consentToCredit(false);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {!tool && !created && (
        <details>
          <summary>Set up prices yourself · No AI credits</summary>
          <p>
            Keep your description above while you try a fixed fee or a quantity
            discount. Your draft uses only the prices entered below.
          </p>
          <UnitStarter save={saveWithoutCredit} busy={busy} />
        </details>
      )}
      {needsFacts && prompt.trim().length >= 5 && (
        <label>
          What prices or rules should we use?
          <input
            disabled={busy}
            maxLength={400}
            value={facts}
            placeholder="For example, 20 per copy plus 500 setup, or describe who qualifies"
            onChange={(e) => {
              setFacts(e.target.value);
              approve(false);
              consentToCredit(false);
            }}
          />
        </label>
      )}
      {!tool && (
        <Dropdown
          label="Draft currency"
          value={currency}
          disabled={busy}
          options={Array.from(
            new Set([
              "USD",
              "PKR",
              "GBP",
              "EUR",
              "CAD",
              "AUD",
              "AED",
              "INR",
              "SAR",
              ...Intl.supportedValuesOf("currency"),
            ]),
          )}
          onChange={(v) => {
            approve(false);
            consentToCredit(false);
            setCurrency(v);
          }}
        />
      )}
      {proposal?.clarificationQuestions?.map((question) => (
        <div key={question.id}>
          {question.type !== "boolean" &&
            question.type !== "select" &&
            question.prompt}
          {question.type === "boolean" || question.type === "select" ? (
            <Dropdown
              disabled={busy}
              label={question.prompt}
              value={answers[question.id] ?? ""}
              options={
                question.options?.length
                  ? question.options
                  : [
                      { value: "true", label: "Yes" },
                      { value: "false", label: "No" },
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
              aria-label={question.prompt}
              maxLength={400}
              disabled={busy}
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
        </div>
      ))}
      <label>
        <input
          type="checkbox"
          checked={consent}
          disabled={busy || !!created}
          onChange={(e) => consentToCredit(e.target.checked)}
        />
        Use one AI credit for this proposal. Send these details{" "}
        {tool ? "and your saved tool " : ""}to the configured AI provider. Each
        refinement uses another credit. Leave out private customer details.
      </label>
      <div className="lib-actions">
        <Button
          disabled={
            busy ||
            !consent ||
            !!created ||
            missing ||
            (!!proposal && basis === currentBasis && !unresolved) ||
            prompt.trim().length < (tool ? 3 : 5) ||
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
      {error && (
        <p role="alert">
          {error}{" "}
          <Link
            href={
              "/workspaces/tools?workspace=" +
              workspace +
              "&library=1&start=manual"
            }
          >
            Build manually
          </Link>
        </p>
      )}
      {proposal?.remainingCredits != null && (
        <small>{proposal.remainingCredits} AI credits remaining</small>
      )}
      {unresolved && (
        <p role="status">
          Answer the required questions and refine the proposal before
          continuing.
        </p>
      )}
      {config && basis !== currentBasis && (
        <p role="status">
          Your answers changed. Refine the proposal to review the new details.
        </p>
      )}
      {config && !unresolved && basis === currentBasis && !created && (
        <section>
          <h3>{proposal?.recommendedTitle ?? "Review proposed changes"}</h3>
          {proposal?.diffSummary?.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {tool && (
            <p>
              Changes to review ·{" "}
              {changed.join(", ") || "Check the details below"}
            </p>
          )}
          {proposal?.example ? (
            <aside className="panel">
              <strong>Example result · {proposal.example.result}</strong>
              <p>{proposal.example.answers.join(" · ")}</p>
            </aside>
          ) : (
            <p>Test your own answers in Live preview before publishing.</p>
          )}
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
                  {JSON.stringify(
                    {
                      pricing,
                      questions: config.fields,
                      rules: config.decisionRules,
                      rates: config.derivedVariables,
                      manual: config.manual,
                    },
                    null,
                    2,
                  )}
                </pre>
              </details>
            </dd>
          </dl>
          <p>
            {tool
              ? "Try these changes in Live preview. You can still discard them before saving."
              : "Save a private draft to test more examples in the builder."}
          </p>
          <label>
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I reviewed the proposed prices and rules. Nothing will be published.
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
            {tool ? "Try changes in Live preview" : "Save reviewed draft"}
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
