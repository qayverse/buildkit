import { Dropdown } from "../dropdown";
import { evaluate, visible } from "../rules/engine";
import { useState } from "react";
import { result, type Tool } from "../model";
import type { Document } from "./document";
export function Preview({ doc, tool }: { doc: Document; tool: Tool }) {
  const [step, go] = useState(1),
    [values, set] = useState<Record<string, string>>({}),
    [finished, finish] = useState(false);
  const quantity = doc.fields.find((f) => f.kind === "Quantity")!;
  return (
    <form
      className="vb-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (step < doc.steps) go(step + 1);
        else finish(true);
      }}
    >
      <h2>{doc.title || tool.name}</h2>
      {finished ? (
        <>
          <h3>{doc.resultTitle || "Your result"}</h3>
          <output>
            {tool.rules
              ? evaluate(tool.rules, doc, values, tool.currency ?? "USD")
              : result(tool, values[quantity.id] ?? "")}
          </output>
          <button
            type="button"
            onClick={() => {
              finish(false);
              go(1);
              set({});
            }}
          >
            Start again
          </button>
        </>
      ) : (
        <>
          {doc.progress && (
            <small>
              Step {step} of {doc.steps}
            </small>
          )}
          {doc.fields
            .filter(
              (f) =>
                f.step === step &&
                (!tool.rules || visible(f.id, tool.rules, values)),
            )
            .map((f) => {
              const props = {
                value: values[f.id] ?? "",
                required: f.required || f.kind === "Quantity",
                onChange: (
                  e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
                ) => set({ ...values, [f.id]: e.target.value }),
              };
              if (f.kind === "Choice")
                return (
                  <Dropdown
                    key={f.id}
                    label={f.label || f.kind}
                    value={values[f.id] ?? ""}
                    required={f.required}
                    options={[
                      ...new Set(
                        f.choices
                          .split(",")
                          .map((value) => value.trim())
                          .filter(Boolean),
                      ),
                    ]}
                    onChange={(value) => set({ ...values, [f.id]: value })}
                  />
                );
              return (
                <label key={f.id}>
                  {f.label || f.kind}
                  <input
                    {...props}
                    type={f.kind === "Number" ? "number" : "text"}
                    step="any"
                    maxLength={f.kind === "Quantity" ? 6 : 256}
                    pattern={
                      f.kind === "Quantity" ? "[1-9][0-9]{0,5}" : undefined
                    }
                  />
                </label>
              );
            })}
          <div className="lib-actions">
            {step > 1 && (
              <button type="button" onClick={() => go(step - 1)}>
                Back
              </button>
            )}
            <button className="primary" style={{ background: doc.color }}>
              {step === doc.steps ? "Calculate" : "Continue"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
