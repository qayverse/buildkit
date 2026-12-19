"use client";
import { Dropdown } from "../dropdown";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { templates, valid, type Draft } from "../model";
import { Brand, Test } from "../shared";
import { templateIds } from "../cloud/client";
const steps = ["Business", "Template", "Details", "Review"];
export default function SetupForm({
  draft: d,
  update,
  complete,
  busy,
  status,
  exit = "/",
  available = templateIds,
}: {
  draft: Draft;
  update: (change: Partial<Draft>) => void;
  complete: () => void;
  busy: boolean;
  status: string;
  exit?: string;
  available?: string[];
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [filtered, filter] = useState(false);
  const t = templates[d.template],
    s = d.step;
  function go(step: number) {
    update({ step });
    heading.current?.focus();
  }
  const charge = d.template !== 3 && d.template !== 4;
  return (
    <main className="setup">
      <header>
        <Brand href={exit} />
        {busy ? (
          <span>Saving…</span>
        ) : (
          <Link href={exit}>Exit to dashboard</Link>
        )}
      </header>
      <div className="wizard">
        <ol>
          {steps.map((title, i) => (
            <li
              key={title}
              aria-current={i === s ? "step" : undefined}
              className={i <= s ? "done" : ""}
            >
              <span>{i < s ? <Check /> : i + 1}</span>
              {title}
            </li>
          ))}
        </ol>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (s < 3) {
              if (s === 1 && !d.name) {
                update({
                  step: 2,
                  name: t.title,
                  rate: ["0.20", "75", "5", "100", "10", "20"][d.template],
                  fee: ["10", "500", "3", "0", "0", "0"][d.template],
                });
                heading.current?.focus();
              } else go(s + 1);
              return;
            }
            if (valid(d) && !busy) complete();
          }}
        >
          <h1 tabIndex={-1} ref={heading}>
            {
              [
                "Tell us about your business",
                "What do customers need?",
                "Make it yours",
                "Try it as a customer",
              ][s]
            }
          </h1>
          <p>
            {
              [
                "Set up your business details for this tool.",
                "Choose a starting point. You can change it before saving.",
                "These example values are editable. Prices use US dollars.",
                "Check a few scenarios before adding this draft. Nothing goes live.",
              ][s]
            }
          </p>
          <fieldset disabled={busy}>
            {!available.includes(templateIds[d.template]) && (
              <p role="alert">
                This template is unavailable. Choose an available template on
                the Template step.
              </p>
            )}
            {s === 0 && (
              <>
                <label>
                  Business name
                  <input
                    required
                    maxLength={60}
                    value={d.business}
                    onChange={(e) => update({ business: e.target.value })}
                  />
                </label>
                <Dropdown
                  label="Industry"
                  value={d.industry}
                  onChange={(industry) => {
                    update({
                      industry,
                      template: Math.max(
                        0,
                        ["Printing", "Events", "Logistics", "Retail"].indexOf(
                          industry,
                        ),
                      ),
                      name: "",
                      rate: "",
                      fee: "0",
                    });
                  }}
                  options={[
                    "Design",
                    "Printing",
                    "Events",
                    "Logistics",
                    "Retail",
                    "Services",
                    "Other",
                  ]}
                />
              </>
            )}
            {s === 1 && (
              <>
                <Dropdown
                  label="Customer goal"
                  value={filtered ? t.goal : "All goals"}
                  onChange={(value) => {
                    const goal = value === "All goals" ? "" : value;
                    filter(Boolean(goal));
                    const template = templates.findIndex(
                      (item) => item.goal === goal,
                    );
                    if (template >= 0 && goal !== t.goal)
                      update({ template, name: "", rate: "", fee: "0" });
                  }}
                  options={[
                    "All goals",
                    ...new Set(templates.map((item) => item.goal)),
                  ]}
                />
                <p role="status">
                  {t.title} · {t.why}
                </p>
                <div className="choices">
                  {templates.map(
                    (item, i) =>
                      (!filtered || item.goal === t.goal) && (
                        <button
                          key={item.title}
                          type="button"
                          disabled={!available.includes(templateIds[i])}
                          aria-pressed={d.template === i}
                          onClick={() =>
                            i !== d.template &&
                            update({
                              template: i,
                              name: "",
                              rate: "",
                              fee: "0",
                            })
                          }
                        >
                          <item.icon />
                          <b>{item.title}</b>
                          <small>{item.why}</small>
                          {d.template === i && <Check />}
                        </button>
                      ),
                  )}
                </div>
              </>
            )}
            {s === 2 && (
              <>
                <label>
                  Tool name
                  <input
                    required
                    maxLength={64}
                    value={d.name}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <label>
                  {charge
                    ? "Rate per unit (USD) · " + t.unit
                    : d.template === 3
                      ? "Premium budget threshold (USD)"
                      : "Minimum order (items)"}
                  <input
                    required
                    inputMode="decimal"
                    maxLength={9}
                    value={d.rate}
                    onChange={(e) => update({ rate: e.target.value })}
                  />
                </label>
                {charge && (
                  <label>
                    Fixed charge (USD)
                    <input
                      required
                      inputMode="decimal"
                      maxLength={9}
                      value={d.fee}
                      onChange={(e) => update({ fee: e.target.value })}
                    />
                  </label>
                )}
                {!valid(d) && (
                  <p role="alert">
                    Enter a name and a positive{" "}
                    {d.template === 4 ? "whole number" : "rate"}. Use up to six
                    digits
                    {d.template !== 4
                      ? " and two decimal places. Fixed charges can be zero."
                      : "."}
                  </p>
                )}
              </>
            )}
            {s === 3 && (
              <>
                <b>
                  {d.business} · {t.title}
                </b>
                <Test draft={d} />
              </>
            )}
            <footer>
              {s > 0 && (
                <button type="button" onClick={() => go(s - 1)}>
                  <ArrowLeft />
                  Back
                </button>
              )}
              <button
                className="primary"
                disabled={
                  busy ||
                  (s >= 1 && !available.includes(templateIds[d.template])) ||
                  !d.business.trim() ||
                  (s >= 2 && !valid(d))
                }
              >
                {busy ? "Saving…" : s === 3 ? "Save draft" : "Continue"}
                <ArrowRight />
              </button>
            </footer>
          </fieldset>
        </form>
        <small className="saved" role="status">
          {status}
        </small>
      </div>
    </main>
  );
}
