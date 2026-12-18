"use client";
import { useEffect, useRef, useState } from "react";
import { recordEvent, type Event } from "../leads/data";
import { initialDocument } from "../builder/document";
import { evaluate, visible } from "../rules/engine";
import { result, type Tool } from "../model";
import { copy, type Language } from "./copy";
import "./widget.css";

export function CustomerWidget({ tool }: { tool: Tool }) {
  const [language, setLanguage] = useState<Language>("en");
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [resultShown, showResult] = useState(false);
  const [confirmation, confirm] = useState(false);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState({
    name: "",
    email: "",
    consent: false,
  });
  const session = useRef<string | null>(null);
  const submitted = useRef(false);

  const source =
    typeof window === "undefined"
      ? "direct"
      : (new URLSearchParams(location.search).get("source") ?? "direct").slice(
          0,
          80,
        );
  const device =
    typeof window === "undefined"
      ? "desktop"
      : window.innerWidth < 600
        ? "mobile"
        : window.innerWidth < 900
          ? "tablet"
          : "desktop";
  useEffect(() => {
    session.current ??= crypto.randomUUID();
    recordEvent({
      id: session.current + ":view",
      session: session.current!,
      toolId: tool.id,
      action: "view",
      at: new Date().toISOString(),
      source,
      device,
    });
  }, [tool.id, source, device]);
  function track(action: Event["action"]) {
    recordEvent({
      id: session.current + ":" + action,
      session: session.current!,
      toolId: tool.id,
      action,
      at: new Date().toISOString(),
      source,
      device,
    });
  }
  const t = copy[language];
  const document = tool.builder ?? initialDocument(tool.name);
  const quantity = document.fields.find((field) => field.kind === "Quantity")!;
  const computed = tool.rules
    ? evaluate(tool.rules, document, values, tool.currency ?? "USD")
    : result(tool, values[quantity.id] ?? "");
  const fields = document.fields.filter(
    (field) =>
      field.step === step &&
      (!tool.rules || visible(field.id, tool.rules, values)),
  );
  const recommendation =
    tool.template === 3
      ? "Premium / Essential"
      : tool.template === 4
        ? "Eligibility review"
        : "Ask for a tailored quote";

  function advance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      fields.some(
        (field) =>
          (field.required || field.kind === "Quantity") &&
          !values[field.id]?.trim(),
      )
    ) {
      setMessage(t.required);
      return;
    }
    setMessage("");
    track("start");
    if (step < document.steps) setStep(step + 1);
    else {
      track("calculate");
      showResult(true);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current) return;
    if (
      !contact.name.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) ||
      !contact.consent
    ) {
      setMessage(t.required);
      return;
    }
    try {
      const key = "buildkit.customer.requests.v1";
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (!Array.isArray(saved) || saved.length >= 100) throw Error();
      localStorage.setItem(
        key,
        JSON.stringify([
          ...saved,
          {
            id: crypto.randomUUID(),
            toolId: tool.id,
            name: contact.name.trim(),
            email: contact.email.trim(),
            result: computed,
            at: new Date().toISOString(),
            status: "new",
            source,
            device,
            consent: true,
          },
        ]),
      );
      setMessage("");
      submitted.current = true;
      track("submit");
      confirm(true);
    } catch {
      setMessage("Unable to save this request on this device.");
    }
  }

  return (
    <section
      className="cw"
      lang={language}
      dir={language === "ur" || language === "ar" ? "rtl" : "ltr"}
      style={{ borderTopColor: document.color }}
    >
      <div className="cw-top">
        <strong>{document.title || tool.name}</strong>
        <label>
          Language{" "}
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value as Language)}
          >
            {(Object.keys(copy) as Language[]).map((code) => (
              <option key={code} value={code}>
                {code.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      {confirmation ? (
        <div role="status" className="cw-result">
          <h2>{t.done}</h2>
          <button
            onClick={() => {
              confirm(false);
              showResult(false);
              setStep(1);
              setValues({});
              setContact({ name: "", email: "", consent: false });
            }}
          >
            {t.again}
          </button>
        </div>
      ) : resultShown ? (
        <div className="cw-result">
          <small>{t.rate}</small>
          <h2>{document.resultTitle}</h2>
          <output aria-live="polite">{computed}</output>
          <div className="cw-comparison">
            <h3>{t.compare}</h3>
            <p>
              {tool.template === 3
                ? "Essential · Premium"
                : tool.template === 4
                  ? "Eligible · Below minimum"
                  : "Standard · Custom quote"}
            </p>
            <small>
              {t.addon} · {recommendation}
            </small>
          </div>
          <button
            onClick={() => {
              showResult(false);
              setStep(1);
            }}
          >
            {t.again}
          </button>
          <form onSubmit={submit}>
            <h3>{t.contact}</h3>
            <label>
              {t.name}
              <input
                maxLength={80}
                value={contact.name}
                onChange={(event) =>
                  setContact({ ...contact, name: event.target.value })
                }
                required
              />
            </label>
            <label>
              {t.email}
              <input
                type="email"
                maxLength={254}
                value={contact.email}
                onChange={(event) =>
                  setContact({ ...contact, email: event.target.value })
                }
                required
              />
            </label>
            <label className="cw-consent">
              <input
                type="checkbox"
                checked={contact.consent}
                onChange={(event) =>
                  setContact({ ...contact, consent: event.target.checked })
                }
                required
              />
              {t.consent}
            </label>
            <button type="submit">{t.send}</button>
          </form>
        </div>
      ) : (
        <form onSubmit={advance}>
          <div className="cw-progress">
            <span>
              {step} / {document.steps}
            </span>
            <progress value={step} max={document.steps} />
          </div>
          {fields.map((field) => (
            <label key={field.id}>
              {field.kind === "Quantity" ? t.quantity : field.label}
              {field.kind === "Choice" ? (
                <select
                  value={values[field.id] ?? ""}
                  required={field.required}
                  onChange={(event) =>
                    setValues({ ...values, [field.id]: event.target.value })
                  }
                >
                  <option value="">—</option>
                  {field.choices
                    .split(",")
                    .map((value) => value.trim())
                    .filter(Boolean)
                    .map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                </select>
              ) : (
                <input
                  type={field.kind === "Number" ? "number" : "text"}
                  inputMode={field.kind === "Quantity" ? "numeric" : undefined}
                  pattern={
                    field.kind === "Quantity" ? "[1-9][0-9]{0,5}" : undefined
                  }
                  maxLength={field.kind === "Quantity" ? 6 : 256}
                  required={field.required || field.kind === "Quantity"}
                  value={values[field.id] ?? ""}
                  onChange={(event) =>
                    setValues({ ...values, [field.id]: event.target.value })
                  }
                />
              )}
            </label>
          ))}
          <div className="cw-actions">
            {step > 1 && (
              <button type="button" onClick={() => setStep(step - 1)}>
                {t.back}
              </button>
            )}
            <button type="submit">
              {step === document.steps ? t.calculate : t.next}
            </button>
          </div>
        </form>
      )}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
