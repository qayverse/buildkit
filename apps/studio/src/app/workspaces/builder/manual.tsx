"use client";
import { useState } from "react";
import { Plus, ArrowUp, ArrowDown, Trash2, ClipboardList } from "lucide-react";
import { useUnsavedDraft } from "./unsaved";
import type { Config, Field } from "./page-types";
import "./manual.css";
const types = [
  ["number", "Number"],
  ["radio", "Pick one"],
  ["multi_select", "Pick several"],
  ["select", "Dropdown"],
  ["date", "Event date"],
  ["text", "Short answer"],
];
const id = (prefix: string) => prefix + crypto.randomUUID().replaceAll("-", "");
const option = () => ({ label: "", value: id("o"), priceDelta: 0 });
function question(kind: string): Field {
  const options = ["radio", "select", "multi_select"].includes(kind)
    ? [option()]
    : undefined;
  return {
    id: id("q"),
    type: kind === "date" ? "text" : kind,
    label: "",
    required: kind !== "multi_select",
    ...(kind === "date" ? { calendar: true } : {}),
    ...(kind === "number" ? { step: 1, min: 1, max: 10000, rate: 0 } : {}),
    options,
  };
}
const currencies = [
  "PKR",
  "USD",
  "GBP",
  "EUR",
  "CAD",
  "AUD",
  "AED",
  "INR",
  "SAR",
];
function start(kind: string): Config {
  const decision = kind !== "quote";
  const first = decision ? question("number") : undefined;
  return {
    manual: {
      feeLabel: "Base fee",
      ...(first
        ? {
            decision: {
              field: first.id,
              minimum: 10,
              above: {
                label: kind === "eligibility" ? "Eligible" : "Larger package",
                explanation: "You meet the minimum.",
              },
              below: {
                label:
                  kind === "eligibility" ? "Below minimum" : "Starter package",
                explanation: "Your answer is below the minimum.",
              },
            },
          }
        : {}),
    },
    currency: "PKR",
    fields: first ? [first] : [],
    pricing: { mode: "per_unit", baseFee: 0, unitRate: 0, decimals: 2 },
    results: {
      ...(decision ? { kind } : {}),
      headline: decision ? "Your result" : "Your estimated price",
      showBreakdown: !decision,
      ctaLabel: decision ? "Contact us" : "Request a quote",
    },
    leadCapture: { enabled: true, direct: true, channel: "inbox" },
  };
}
const moneyOK = (v: number) =>
  Number.isFinite(v) &&
  v >= 0 &&
  v <= 1e8 &&
  Math.abs(v * 100 - Math.round(v * 100)) < 0.00001;
export function manualProblem(c: Config) {
  if (!c.manual) return "";
  if (new TextEncoder().encode(JSON.stringify(c)).length > 210000)
    return "Shorten your questions or remove some choices to save this tool.";
  const d = c.manual.decision;
  if (!c.fields.length) return "Add your first question to get started.";
  if (
    !c.results?.headline?.toString().trim() ||
    !c.results.ctaLabel?.toString().trim()
  )
    return "Add a result heading and a contact label.";
  const unique = (a: string[]) =>
    new Set(a.map((x) => x.trim().toLowerCase())).size === a.length;
  const fee = Number(c.pricing?.baseFee);
  if (!moneyOK(fee) || !c.manual.feeLabel.trim())
    return "Check the fixed charge and its name.";
  let ceiling = fee;
  for (const [i, f] of c.fields.entries()) {
    if (!f.label.trim()) return "Give question " + (i + 1) + " a name.";
    if (
      f.chargeBy &&
      c.fields.some(
        (x) => x.id === f.chargeBy && x.chargeBy === f.id && f.rate && x.rate,
      )
    )
      return "Enter the combined rate on just one of the two measurements.";
    const factor = c.fields.find((v) => v.id === f.chargeBy)?.max ?? 1;
    if (f.type === "number") {
      if (
        f.min == null ||
        f.max == null ||
        !Number.isFinite(f.min) ||
        !Number.isFinite(f.max) ||
        f.min < 0 ||
        f.max > 1e6 ||
        f.min >= f.max ||
        (f.step === 1 && (!Number.isInteger(f.min) || !Number.isInteger(f.max)))
      )
        return f.label + " needs a valid range between 0 and 1,000,000.";
      if (!moneyOK(f.rate ?? 0)) return "Check the rate for " + f.label + ".";
      ceiling += factor * f.max * (f.rate ?? 0);
    }
    if (f.options) {
      if (
        !f.options.length ||
        f.options.some((o) => !o.label.trim() || !moneyOK(o.priceDelta ?? 0)) ||
        !unique(f.options.map((o) => o.label))
      )
        return (
          "Give each option in " +
          f.label +
          " a different name and a valid price."
        );
      ceiling +=
        factor * f.options.reduce((s, o) => s + (o.priceDelta ?? 0), 0);
    }
  }
  if (!unique(c.fields.map((f) => f.label)))
    return "Give each question a different name.";
  if (d) {
    const q = c.fields.find((f) => f.id === d.field);
    if (
      !q ||
      !Number.isFinite(d.minimum) ||
      d.minimum <= (q.min ?? 0) ||
      d.minimum > (q.max ?? 1e6)
    )
      return "Set the cutoff above the minimum and within the question range.";
    if (
      d.tiers?.some(
        (tier, i, tiers) =>
          !Number.isFinite(tier.minimum) ||
          tier.minimum <= (tiers[i - 1]?.minimum ?? d.minimum) ||
          tier.minimum > (q.max ?? 1e6) ||
          !tier.label.trim() ||
          !tier.explanation.trim(),
      )
    )
      return "Give each result a title and reason. Use increasing cutoffs within the question range.";
    if (
      [d.above, d.below].some((r) => !r.label.trim() || !r.explanation.trim())
    )
      return "Describe both possible results.";
  } else if (!ceiling) return "Add a fixed charge, a rate or a priced option.";
  if (ceiling > 1e11)
    return "Reduce the maximum quantities or rates to keep totals under 100 billion.";
  const lead = c.leadCapture;
  if (
    lead?.enabled &&
    lead.channel !== "whatsapp" &&
    lead.consentText !== undefined &&
    !String(lead.consentText).trim()
  )
    return "Add a consent message in Appearance.";
  if (
    lead?.enabled &&
    lead.channel !== "inbox" &&
    !/^\+?[1-9]\d{9,14}$/.test(
      String(lead.whatsappNumber ?? "").replace(/[ ()-]/g, ""),
    )
  )
    return "In Appearance, add a WhatsApp number with country code or select Form only.";
  return "";
}

function Amount({
  label,
  value,
  set,
  step = 0.01,
  max = 1e8,
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  step?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        step={step}
        max={max}
        required
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}
type Props = { draft: Config; edit: (c: Config) => void; disabled: boolean };
export function ManualEditor({ draft: c, edit, disabled }: Props) {
  const [active, select] = useState("");
  const m = c.manual;
  if (!m) return null;
  const d = m.decision,
    fields = c.fields,
    fee = Number(c.pricing?.baseFee);
  const tiers = d?.tiers ?? [];
  const setTiers = (next: typeof tiers) => {
    if (d) edit({ ...c, manual: { ...m, decision: { ...d, tiers: next } } });
  };
  const changeTier = (index: number, values: Partial<(typeof tiers)[number]>) =>
    setTiers(
      tiers.map((row, i) => (i === index ? { ...row, ...values } : row)),
    );
  const focus = fields.find((f) => f.id === active) ?? fields[0];
  const setFields = (next: Field[]) => edit({ ...c, fields: next });
  function patch(f: Field, values: Partial<Field>) {
    setFields(fields.map((row) => (row === f ? { ...row, ...values } : row)));
  }
  const numbers = fields.filter((f) => f.type === "number" && f.required);
  function add(kind: string) {
    const f = question(kind);
    setFields([...fields, f]);
    select(f.id);
  }
  const result = c.results ?? {};
  function settings(data: Record<string, unknown>) {
    edit({ ...c, results: { ...result, ...data } });
  }
  return (
    <fieldset className="manual" disabled={disabled}>
      <div className="mb-main">
        <section>
          <h2>Customer questions</h2>
          <p>Choose what to ask. You can change the order at any time.</p>
          {!fields.length && (
            <div className="mb-summary">
              <strong>Start with a number or a choice</strong>
              <p>
                For a venue, add Guests as a number. Then add Menu with Pick one
                and charge per guest. Use Pick several for optional extras.
              </p>
            </div>
          )}
          {fields.map((f, i) => {
            const locked =
              d?.field === f.id || fields.some((v) => v.chargeBy === f.id);
            const other = numbers.filter((v) => v !== f);
            const move = (n: number) => {
              const next = [...fields];
              next.splice(i, 1);
              next.splice(i + n, 0, f);
              setFields(next);
            };
            const kind = types.find(
              ([k]) => k === (f.calendar ? "date" : f.type),
            )?.[1];
            return (
              <div className="mb-item" key={f.id}>
                <div className="mb-row">
                  <button
                    type="button"
                    className="mb-title"
                    aria-expanded={focus === f}
                    onClick={() => select(f.id)}
                  >
                    {i + 1}. {f.label || "New question"} <small>{kind}</small>
                  </button>
                  <button
                    type="button"
                    aria-label={"Move question " + (i + 1) + " up"}
                    disabled={!i}
                    onClick={() => move(-1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    type="button"
                    aria-label={"Move question " + (i + 1) + " down"}
                    disabled={i === fields.length - 1}
                    onClick={() => move(1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    type="button"
                    aria-label={"Remove question " + (i + 1)}
                    disabled={locked}
                    onClick={() => {
                      if (
                        !f.label ||
                        window.confirm("Remove " + f.label + " and its prices?")
                      )
                        setFields(fields.filter((v) => v !== f));
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
                {focus === f && (
                  <div className="mb-body">
                    <label>
                      Question name
                      <input
                        maxLength={160}
                        value={f.label}
                        placeholder={
                          f.type === "number"
                            ? "How many guests?"
                            : f.options
                              ? "Choose a menu"
                              : "Event details"
                        }
                        onChange={(e) => patch(f, { label: e.target.value })}
                      />
                    </label>
                    <label className="mb-check">
                      <input
                        type="checkbox"
                        checked={!!f.required}
                        disabled={locked}
                        onChange={(e) =>
                          patch(f, { required: e.target.checked })
                        }
                      />{" "}
                      Required answer
                    </label>
                    {locked && (
                      <small>
                        This answer is used in the result. Keep it required or
                        change what uses it first.
                      </small>
                    )}
                    {f.calendar && (
                      <small>Today or a future date, based on UTC.</small>
                    )}
                    {f.type === "number" && (
                      <>
                        <div className="mb-columns">
                          {(["min", "max"] as const).map((k) => (
                            <Amount
                              key={k}
                              label={k === "min" ? "Minimum" : "Maximum"}
                              max={1e6}
                              step={f.step}
                              value={f[k] ?? 0}
                              set={(v) => patch(f, { [k]: v })}
                            />
                          ))}
                        </div>
                        <label className="mb-check">
                          <input
                            type="checkbox"
                            checked={f.step === 0.01}
                            onChange={(e) =>
                              patch(f, { step: e.target.checked ? 0.01 : 1 })
                            }
                          />{" "}
                          Allow decimals
                        </label>
                        {!d && (
                          <Amount
                            label={"Price per unit (" + c.currency + ")"}
                            value={f.rate ?? 0}
                            set={(rate) => patch(f, { rate })}
                          />
                        )}
                      </>
                    )}
                    {!d && (f.options || f.type === "number") && (
                      <>
                        {other.length > 0 && (
                          <label>
                            {f.options
                              ? "Apply each option price"
                              : "Multiply this charge by"}
                            <select
                              value={f.chargeBy ?? ""}
                              onChange={(e) =>
                                patch(f, {
                                  chargeBy: e.target.value || undefined,
                                })
                              }
                            >
                              <option value="">
                                {f.options
                                  ? "Once per order"
                                  : "No other quantity"}
                              </option>
                              {other.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {f.options ? "Per unit of " : ""}
                                  {v.label || "Unnamed number"}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <small>
                          Use 0 for an answer that doesn’t change the price.
                          {f.options && !other.length
                            ? " Add a required number question for per-person pricing."
                            : ""}
                        </small>
                      </>
                    )}
                    {f.options?.map((o, j) => {
                      const update = (p: Partial<typeof o>) =>
                        patch(f, {
                          options: f.options?.map((x) =>
                            x === o ? { ...x, ...p } : x,
                          ),
                        });
                      return (
                        <div className="mb-option" key={o.value}>
                          <label>
                            Option {j + 1}
                            <input
                              maxLength={120}
                              value={o.label}
                              placeholder="Gold"
                              onChange={(e) =>
                                update({ label: e.target.value })
                              }
                            />
                          </label>
                          {!d && (
                            <Amount
                              label={"Price (" + c.currency + ")"}
                              value={o.priceDelta ?? 0}
                              set={(priceDelta) => update({ priceDelta })}
                            />
                          )}
                          <button
                            type="button"
                            aria-label={"Remove option " + (j + 1)}
                            disabled={f.options?.length === 1}
                            onClick={() =>
                              patch(f, {
                                options: f.options?.filter((x) => x !== o),
                              })
                            }
                          >
                            <Trash2 />
                          </button>
                        </div>
                      );
                    })}
                    {f.options && (
                      <button
                        type="button"
                        disabled={f.options.length >= 20}
                        onClick={() =>
                          patch(f, {
                            options: [...(f.options ?? []), option()],
                          })
                        }
                      >
                        <Plus /> Add option
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <div className="mb-add">
            {types.map(([key, label]) => (
              <button
                key={key}
                type="button"
                disabled={fields.length >= 30}
                onClick={() => add(key)}
              >
                <Plus />
                {label}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2>{d ? "Choose a result" : "Pricing"}</h2>
          {d ? (
            <>
              <label>
                Decide using
                <select
                  value={d.field}
                  onChange={(e) =>
                    edit({
                      ...c,
                      manual: {
                        ...m,
                        decision: { ...d, field: e.target.value },
                      },
                    })
                  }
                >
                  {numbers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label || "First number"}
                    </option>
                  ))}
                </select>
              </label>
              <Amount
                label="Cutoff"
                value={d.minimum}
                max={1e6}
                set={(minimum) =>
                  edit({ ...c, manual: { ...m, decision: { ...d, minimum } } })
                }
              />
              {(["below", "above"] as const).map((key) => (
                <div className="mb-body" key={key}>
                  <strong>
                    {key === "above" ? "At or above" : "Below"}{" "}
                    {Number.isFinite(d.minimum) ? d.minimum : "the cutoff"}
                    {key === "above" &&
                      tiers[0] &&
                      " and below " + tiers[0].minimum}
                  </strong>
                  {(["label", "explanation"] as const).map((k) => (
                    <label key={k}>
                      {k === "label" ? "Result" : "Why it fits"}
                      <input
                        maxLength={k === "label" ? 160 : 400}
                        value={d[key][k]}
                        onChange={(e) =>
                          edit({
                            ...c,
                            manual: {
                              ...m,
                              decision: {
                                ...d,
                                [key]: { ...d[key], [k]: e.target.value },
                              },
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              ))}
              {tiers.map((tier, i) => (
                <div key={i} className="mb-body">
                  <Amount
                    label="At or above"
                    value={tier.minimum}
                    max={1e6}
                    set={(minimum) => changeTier(i, { minimum })}
                  />
                  {tiers[i + 1] && (
                    <small>Up to, but excluding {tiers[i + 1].minimum}</small>
                  )}
                  <label>
                    Result
                    <input
                      maxLength={160}
                      value={tier.label}
                      onChange={(e) => changeTier(i, { label: e.target.value })}
                    />
                  </label>
                  <label>
                    Why it fits
                    <input
                      maxLength={400}
                      value={tier.explanation}
                      onChange={(e) =>
                        changeTier(i, { explanation: e.target.value })
                      }
                    />
                  </label>
                  {c.results?.kind === "eligibility" && (
                    <label>
                      <input
                        type="checkbox"
                        checked={tier.eligible}
                        onChange={(e) =>
                          changeTier(i, { eligible: e.target.checked })
                        }
                      />{" "}
                      Eligible in this range
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => setTiers(tiers.filter((_, j) => i !== j))}
                  >
                    Remove result
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={tiers.length >= 8}
                onClick={() =>
                  setTiers([
                    ...tiers,
                    {
                      minimum: (tiers.at(-1)?.minimum ?? d.minimum) + 1,
                      label: "",
                      explanation: "",
                      eligible: true,
                    },
                  ])
                }
              >
                Add another result
              </button>
            </>
          ) : (
            <>
              <label>
                Currency
                <select
                  value={c.currency}
                  onChange={(e) => edit({ ...c, currency: e.target.value })}
                >
                  {currencies.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <div className="mb-columns">
                <label>
                  Fixed charge name
                  <input
                    maxLength={80}
                    value={m.feeLabel}
                    onChange={(e) =>
                      edit({ ...c, manual: { ...m, feeLabel: e.target.value } })
                    }
                  />
                </label>
                <Amount
                  label="Fixed charge"
                  value={fee}
                  set={(baseFee) =>
                    edit({ ...c, pricing: { ...c.pricing, baseFee } })
                  }
                />
              </div>
              <small>
                Added once to every quote. Use 0 if there’s no fixed charge.
              </small>
            </>
          )}
        </section>
      </div>
      <aside>
        <h2>
          <ClipboardList /> Customer result
        </h2>
        <label>
          Heading
          <input
            value={String(result.headline ?? "")}
            maxLength={160}
            onChange={(e) => settings({ headline: e.target.value })}
          />
        </label>
        <label>
          Request form heading
          <input
            value={String(result.ctaLabel ?? "")}
            maxLength={80}
            onChange={(e) => settings({ ctaLabel: e.target.value })}
          />
        </label>
        {!d && (
          <label className="mb-check">
            <input
              type="checkbox"
              checked={!!result.showBreakdown}
              onChange={(e) => settings({ showBreakdown: e.target.checked })}
            />{" "}
            Show price breakdown
          </label>
        )}
        <div className="mb-summary">
          <strong>{d ? "Possible results" : "How the total works"}</strong>
          {d ? (
            <p>
              {d.above.label} / {d.below.label}
            </p>
          ) : (
            <>
              {fee > 0 && (
                <p>
                  {m.feeLabel} · {c.currency} {fee.toLocaleString()}
                </p>
              )}
              {fields.map((f) => {
                const by = fields.find((x) => x.id === f.chargeBy);
                return (
                  <div key={f.id}>
                    {!!f.rate && (
                      <p>
                        {f.label} × {f.rate}
                        {by ? " × " + by.label : ""}
                      </p>
                    )}
                    {f.options
                      ?.filter((o) => o.priceDelta)
                      .map((o) => (
                        <p key={o.value}>
                          {o.label} · {c.currency} {o.priceDelta}
                          {by ? " × " + by.label : " once"}
                        </p>
                      ))}
                  </div>
                );
              })}
            </>
          )}
        </div>
        <small>
          Use Live preview in your draft to try real answers. Choose WhatsApp or
          a form in Appearance.
        </small>
      </aside>
    </fieldset>
  );
}
export function ManualStart({
  busy,
  save,
  error,
  cancel,
}: {
  busy: boolean;
  save: (name: string, c: Config) => void;
  error: string;
  cancel: () => void;
}) {
  const [name, setName] = useState(""),
    [original] = useState(() => start("quote")),
    [draft, edit] = useState(original);
  const dirty = !!name || JSON.stringify(draft) !== JSON.stringify(original);
  useUnsavedDraft(dirty && !busy);
  const issue = manualProblem(draft);
  return (
    <div className="mb-start">
      <div className="mb-head">
        <div>
          <h1>Build from scratch</h1>
          <p>Set up your questions and result, then try it privately.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (!dirty || window.confirm("Discard this unsaved tool?"))
              cancel();
          }}
        >
          Back to library
        </button>
      </div>
      <div className="mb-columns">
        <label>
          Tool name
          <input
            disabled={busy}
            maxLength={120}
            value={name}
            placeholder="Royal Palace Marquee"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          What should customers get?
          <select
            disabled={busy}
            value={String(draft.results?.kind ?? "quote")}
            onChange={(e) => {
              if (
                JSON.stringify(draft) === JSON.stringify(original) ||
                window.confirm(
                  "Change the result type and reset questions and pricing?",
                )
              )
                edit(start(e.target.value));
            }}
          >
            <option value="quote">Price estimate or quotation</option>
            <option value="recommendation">Package recommendation</option>
            <option value="eligibility">Eligibility check</option>
          </select>
        </label>
      </div>
      <ManualEditor draft={draft} edit={edit} disabled={busy} />
      <div className="mb-foot">
        <span role="status">
          {error ||
            (!name.trim()
              ? "Enter a tool name."
              : issue || "Ready for a private test.")}
        </span>
        <button
          className="primary"
          disabled={busy || !name.trim() || !!issue}
          onClick={() => save(name.trim(), draft)}
        >
          {busy ? "Creating…" : "Create private draft"}
        </button>
      </div>
    </div>
  );
}
