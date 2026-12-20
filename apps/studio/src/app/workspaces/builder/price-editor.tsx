import { useEffect, useState } from "react";
import { api, reason } from "../../onboarding/store";
import { Button } from "../../controls";
import type { Config } from "./page-types";
import "./price-editor.css";

export function simplePrice(config: Config) {
  const field = config.fields[0];
  return (
    config.fields.length === 1 &&
    field?.type === "number" &&
    config.pricing?.mode === "per_unit" &&
    config.pricing.unitFieldId === field.id &&
    ![config.decisionRules, config.derivedVariables, config.lookupTables].some(
      (list) => Array.isArray(list) && list.length,
    ) &&
    !config.results?.showRange
  );
}

type Answer = {
  total: number;
  currency: string;
  validationErrors: { message: string }[];
};
export function PriceEditor({
  draft,
  path,
  disabled,
  edit,
  customize,
}: {
  draft: Config;
  path: string;
  disabled: boolean;
  edit: (value: Config) => void;
  customize: () => void;
}) {
  const field = draft.fields[0];
  const [quantity, setQuantity] = useState(
    String(field.defaultValue ?? field.min ?? 1),
  );
  const [retry, refresh] = useState(0);
  const [response, setResponse] = useState<{
    key: string;
    answer?: Answer;
    error?: string;
  }>();
  const pricing = draft.pricing!;
  const config = JSON.stringify(draft);
  const key = JSON.stringify([path, quantity, config, retry]);
  const invalid =
    !quantity.trim() ||
    !Number.isFinite(Number(quantity)) ||
    (field.min !== undefined && Number(quantity) < field.min) ||
    (field.max !== undefined && Number(quantity) > field.max) ||
    (field.step === 1 && !Number.isInteger(Number(quantity)));
  const badRate =
    Number(pricing.unitRate) < 0 ||
    Number(pricing.baseFee) < 0 ||
    !Number.isFinite(pricing.unitRate) ||
    !Number.isFinite(pricing.baseFee);
  useEffect(() => {
    if (invalid || badRate) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<Answer>(
        path + "/simulate",
        "POST",
        {
          inputs: { [field.id]: Number(quantity) },
          configOverride: JSON.parse(config),
        },
        undefined,
        controller.signal,
      )
        .then((answer) => {
          if (!controller.signal.aborted) setResponse({ key, answer });
        })
        .catch((error) => {
          if (!controller.signal.aborted)
            setResponse({ key, error: reason(error) });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, path, config, field.id, quantity, invalid, badRate]);
  const current = response?.key === key ? response : undefined;
  const answer = current?.answer;
  const note = badRate
    ? "Enter both prices to see the total."
    : invalid
      ? "Check the quantity and the limits shown above."
      : current?.error ||
        answer?.validationErrors.map((e) => e.message).join(" · ");
  const copy = path && field.id === "quantity" && /cop/i.test(field.label);
  return (
    <div className="quote-workbench">
      <section className="panel lib-card">
        <div>
          <small>BUSINESS SETTINGS</small>
          <h2>Your prices</h2>
          <p>
            Use your own rates. Check the result against a job you’ve quoted
            before.
          </p>
        </div>
        {(["unitRate", "baseFee"] as const).map((name) => (
          <label key={name}>
            {name === "unitRate"
              ? copy
                ? "Price per copy"
                : "Price per unit"
              : copy
                ? "Setup fee per order"
                : "Fixed fee per order"}{" "}
            ({draft.currency})
            <input
              inputMode="decimal"
              type="number"
              min="0"
              step="any"
              required
              disabled={disabled}
              value={
                Number.isFinite(pricing[name]) ? Number(pricing[name]) : ""
              }
              onChange={(event) =>
                edit({
                  ...draft,
                  pricing: { ...pricing, [name]: event.target.valueAsNumber },
                })
              }
            />
            <small>
              {name === "unitRate"
                ? "Multiplied by the customer’s quantity."
                : "Added once. Enter 0 if there’s no extra fee."}
            </small>
          </label>
        ))}
        <Button variant="outline" onClick={customize}>
          Edit customer question →
        </Button>
      </section>
      <section className="panel lib-card price-example">
        <div>
          <small>PRIVATE EXAMPLE</small>
          <h2>What customers see</h2>
          <p>
            Try another quantity. This won’t change your saved rates or create a
            lead.
          </p>
        </div>
        <label>
          {field.label}
          <input
            value={quantity}
            type="number"
            min={field.min}
            max={field.max}
            step={field.step ?? "any"}
            onChange={(event) => setQuantity(event.target.value)}
          />
          <small>
            {field.min != null && "Minimum " + field.min}
            {field.max != null && " · Maximum " + field.max}
            {field.step === 1 && " · Whole numbers"}
          </small>
        </label>
        {copy && (
          <div className="lib-actions">
            {[1, 250]
              .filter(
                (n) => n >= (field.min ?? 1) && n <= (field.max ?? Infinity),
              )
              .map((n) => (
                <Button
                  key={n}
                  variant="outline"
                  onClick={() => setQuantity(String(n))}
                >
                  Try {n}
                </Button>
              ))}
            <Button
              variant="outline"
              onClick={() =>
                setQuantity(String(field.defaultValue ?? field.min ?? 1))
              }
            >
              Reset sample
            </Button>
          </div>
        )}
        <div className="price-answer" aria-live="polite">
          {note ? (
            <p>{note}</p>
          ) : answer ? (
            <>
              <span>
                {quantity} × {draft.currency} {String(pricing.unitRate)} +{" "}
                {String(pricing.baseFee)} fixed
              </span>
              <strong>
                {new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: answer.currency,
                  minimumFractionDigits: Number(pricing.decimals ?? 2),
                  maximumFractionDigits: Number(pricing.decimals ?? 2),
                }).format(answer.total)}
              </strong>
            </>
          ) : (
            "Updating example…"
          )}
          {current?.error && (
            <Button onClick={() => refresh((n) => n + 1)}>Try again</Button>
          )}
        </div>
      </section>
    </div>
  );
}
