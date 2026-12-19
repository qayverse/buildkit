"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useFeedback, useNotice } from "../../feedback";
import { WorkspaceAccess, type Access } from "../access";
import { ConnectedAssistant } from "../resources/assistant";
import { SchemaSection } from "./schema-section";
import { Brand } from "../../shared";
import { Button, Skeleton } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, reason, Failure } from "../../onboarding/store";
import "../../library/library.css";
import "../../builder/studio.css";

type Field = {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  defaultValue?: string | number | boolean | string[];
  min?: number;
  max?: number;
  options?: { value: string; label: string; priceDelta?: number }[];
};
type Config = Record<string, unknown> & {
  fields: Field[];
  currency?: string;
  pricing?: Record<string, unknown>;
  sections?: { id: string; title: string; fieldIds: string[] }[];
  branding?: Record<string, unknown>;
  results?: Record<string, unknown>;
  leadCapture?: Record<string, unknown>;
};
type Detail = {
  id: string;
  name: string;
  revision: number;
  config: Config;
  versions: { id: string; versionNumber: number }[];
};
export default function ConnectedBuilder() {
  return (
    <WorkspaceAccess>{(access) => <Builder access={access} />}</WorkspaceAccess>
  );
}
function Builder({ access }: { access: Access }) {
  const [path, setPath] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [draft, setDraft] = useState<Config>();
  const [saved, setSaved] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [selected, select] = useState("");
  const [tab, setTab] = useState("Fields");
  const [device, setDevice] = useState("Desktop");
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, show] = useState("");
  const [message, tell] = useState("");
  const [past, remember] = useState<Config[]>([]),
    [future, forward] = useState<Config[]>([]);
  const { confirm: ask } = useFeedback();
  useNotice(message);
  const revision = useRef(0);
  const inFlight = useRef(false);
  async function load(target = path) {
    try {
      const value = await api<Detail>(target);
      revision.current = value.revision;
      setDetail(value);
      setDraft(value.config);
      setSaved(JSON.stringify(value.config));
      setConflict(false);
      warn("");
      remember([]);
      forward([]);
    } catch (e) {
      warn(reason(e));
    }
  }
  useEffect(() => {
    let active = true;
    async function fetchDraft() {
      const params = new URLSearchParams(location.search),
        workspace = params.get("workspace") || "",
        id = params.get("tool") || "";
      if (!isId(workspace) || !isId(id))
        throw Error("Choose a saved tool from your workspace.");
      const target = "/" + workspace + "/widgets/" + id;
      return { target, value: await api<Detail>(target) };
    }
    fetchDraft()
      .then(({ target, value }) => {
        if (active) {
          setPath(target);
          revision.current = value.revision;
          setDetail(value);
          setDraft(value.config);
          setSaved(JSON.stringify(value.config));
        }
      })
      .catch((e) => {
        if (active) warn(e instanceof Failure ? reason(e) : e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const dirty = !!draft && JSON.stringify(draft) !== saved;
  useEffect(() => {
    if (!access.editTools || !dirty || busy || conflict || error || !draft)
      return;
    const timer = setTimeout(() => {
      void save(draft);
    }, 1500);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  async function save(config = draft) {
    if (!access.editTools || !config || inFlight.current || conflict) return;
    inFlight.current = true;
    wait(true);
    warn("");
    try {
      const validation = await api<{
        valid: boolean;
        errors: { message: string }[];
      }>(path + "/validate-rules", "POST", config);
      if (!validation.valid)
        throw new Error(validation.errors.map((e) => e.message).join(" · "));
      const value = await api<Detail>(
        path + "/draft",
        "PATCH",
        config,
        revision.current,
      );
      revision.current = value.revision;
      setDetail(value);
      setSaved(JSON.stringify(config));
      tell("All changes saved");
    } catch (e) {
      if (e instanceof Failure) {
        setConflict(e.status === 409);
        warn(reason(e));
      } else warn(e instanceof Error ? e.message : "Unable to save draft");
    } finally {
      inFlight.current = false;
      wait(false);
    }
  }
  function edit(next: Config) {
    if (!access.editTools || !draft) return;
    remember([...past.slice(-39), draft]);
    forward([]);
    setDraft(next);
    warn("");
    show("");
  }
  function patchField(change: Partial<Field>) {
    if (draft)
      edit({
        ...draft,
        fields: draft.fields.map((f) =>
          f.id === selected ? { ...f, ...change } : f,
        ),
      });
  }
  async function checkpoint(number?: number) {
    if (!access.editTools || busy || dirty || conflict) return;
    wait(true);
    warn("");
    try {
      await api(
        path + "/checkpoints" + (number ? "/" + number + "/restore" : ""),
        "POST",
        {},
        number ? revision.current : undefined,
      );
      await load();
      tell(number ? "Saved version restored" : "Version saved");
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  if (!draft || !detail)
    return (
      <main className="lib">
        {error ? <p role="alert">{error}</p> : <Skeleton />}
        <Link href="/workspaces">Workspaces</Link>
      </main>
    );
  const field = draft.fields.find((f) => f.id === selected);
  return (
    <main className="lib">
      <nav>
        <Link href={"/workspaces/tools?workspace=" + path.split("/")[1]}>
          Saved tools
        </Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Workspace builder · Revision {detail.revision}</small>
          <h1>{detail.name}</h1>
          <p>Your draft is private until an approved version is published.</p>
        </div>
        <div className="lib-actions">
          <Link
            href={
              "/publishing?workspace=" +
              path.split("/")[1] +
              "&tool=" +
              detail.id
            }
            aria-disabled={dirty}
            onClick={(event) => {
              if (dirty || busy) event.preventDefault();
            }}
          >
            Review &amp; publish
          </Link>
          <Button
            disabled={!access.editTools || busy || !dirty || conflict}
            onClick={() => save()}
          >
            Save changes
          </Button>
          <Button
            variant="outline"
            disabled={!access.editTools || busy || dirty || conflict}
            onClick={() => checkpoint()}
          >
            Save version
          </Button>
        </div>
      </div>
      {!access.editTools && (
        <p>
          Your role has view-only access to this draft. You can inspect settings
          and run customer tests.
        </p>
      )}
      <p role="status">
        <span className={"bk-badge " + (dirty ? "draft" : "published")}>
          {busy ? "Saving…" : dirty ? "Unsaved changes" : message || "All changes saved"}
        </span>
      </p>
      {error && <p role="alert">{error}</p>}
      {conflict && (
        <section className="panel lib-card">
          <h2>A newer draft exists</h2>
          <p>Copy any changes you need before loading the latest version.</p>
          <Button
            onClick={() => {
              const blob = new Blob([JSON.stringify(draft, null, 2)], {
                type: "application/json",
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "unsaved-draft.json";
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Download unsaved draft
          </Button>
          <Button onClick={() => load()}>Load latest saved version</Button>
        </section>
      )}
      <div className="lib-filters">
        <Dropdown
          label="Editor section"
          value={tab}
          options={[
            "Fields",
            "Appearance",
            "Rules",
            "Versions",
            "Customer test",
            ...(access.editTools ? ["AI assistant"] : []),
          ]}
          onChange={setTab}
        />
        <Button
          variant="quiet"
          disabled={!access.editTools || !past.length || busy || conflict}
          onClick={() => {
            forward([draft, ...future].slice(0, 40));
            setDraft(past[past.length - 1]);
            remember(past.slice(0, -1));
            warn("");
          }}
        >
          Undo
        </Button>
        <Button
          variant="quiet"
          disabled={!access.editTools || !future.length || busy || conflict}
          onClick={() => {
            remember([...past, draft]);
            setDraft(future[0]);
            forward(future.slice(1));
            warn("");
          }}
        >
          Redo
        </Button>
      </div>
      {tab === "AI assistant" && (
        <ConnectedAssistant
          workspace={path.split("/")[1]}
          tool={detail.id}
          onApplied={() => load()}
        />
      )}
      {tab === "Fields" && (
        <div className="lib-grid lib-builder-grid">
          <section className="panel lib-card">
            <h2>Questions</h2>
            {draft.fields.map((f) => (
              <Button
                key={f.id}
                variant={selected === f.id ? "outline" : "quiet"}
                className="bk-question-row"
                aria-pressed={selected === f.id}
                onClick={() => select(f.id)}
              >
                {f.label}
              </Button>
            ))}
            <Button
              variant="outline"
              disabled={
                !access.editTools || draft.fields.length >= 100 || conflict
              }
              onClick={() => {
                const id = "field_" + crypto.randomUUID().slice(0, 8);
                edit({
                  ...draft,
                  fields: [
                    ...draft.fields,
                    {
                      id,
                      label: "New question",
                      type: "number",
                      required: true,
                      defaultValue: 1,
                    },
                  ],
                  sections: [],
                });
                select(id);
              }}
            >
              Add question
            </Button>
          </section>
          <section className="panel lib-card">
            <h2>Question settings</h2>
            {field ? (
              <>
                <label>
                  Question label
                  <input
                    value={field.label}
                    disabled={!access.editTools}
                    maxLength={160}
                    onChange={(e) => patchField({ label: e.target.value })}
                  />
                </label>
                <Dropdown
                  disabled={!access.editTools}
                  label="Input type"
                  value={field.type}
                  options={[
                    "number",
                    "range",
                    "text",
                    "boolean",
                    "select",
                    "radio",
                    "multi_select",
                  ]}
                  onChange={(type) =>
                    patchField({
                      type,
                      defaultValue: undefined,
                      options: ["select", "radio", "multi_select"].includes(
                        type,
                      )
                        ? [{ value: "standard", label: "Standard" }]
                        : undefined,
                    })
                  }
                />
                <label>
                  <input
                    type="checkbox"
                    disabled={!access.editTools}
                    checked={!!field.required}
                    onChange={(e) => patchField({ required: e.target.checked })}
                  />
                  Required question
                </label>
                {["number", "range"].includes(field.type) &&
                  ["min", "max"].map((key) => (
                    <label key={key}>
                      {key === "min" ? "Minimum value" : "Maximum value"}
                      <input
                        type="number"
                        disabled={!access.editTools}
                        value={field[key as "min" | "max"] ?? ""}
                        onChange={(e) =>
                          patchField({
                            [key]:
                              e.target.value === ""
                                ? undefined
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  ))}
                {field.options && (
                  <SchemaSection
                    disabled={!access.editTools}
                    label="Choices"
                    name="options"
                    value={field.options}
                    change={(options) =>
                      patchField({ options: options as Field["options"] })
                    }
                  />
                )}
                <Button
                  disabled={!access.editTools}
                  onClick={() => {
                    const i = draft.fields.indexOf(field);
                    if (i > 0) {
                      const fields = [...draft.fields];
                      [fields[i - 1], fields[i]] = [fields[i], fields[i - 1]];
                      edit({ ...draft, fields });
                    }
                  }}
                >
                  Move question up
                </Button>
                <Button
                  disabled={!access.editTools}
                  onClick={() =>
                    edit({
                      ...draft,
                      fields: draft.fields.filter((f) => f.id !== field.id),
                      sections: [],
                    })
                  }
                >
                  Remove question
                </Button>
              </>
            ) : (
              <p>Select a question to edit its settings.</p>
            )}
            <SchemaSection
              disabled={!access.editTools}
              label="Steps and question order"
              name="sections"
              value={draft.sections ?? []}
              change={(sections) =>
                edit({ ...draft, sections: sections as Config["sections"] })
              }
            />
          </section>
        </div>
      )}
      {tab === "Appearance" && (
        <section className="panel lib-card">
          <h2>Brand and results</h2>
          <label>
            Currency
            <input
              disabled={!access.editTools}
              maxLength={3}
              value={draft.currency ?? "USD"}
              onChange={(e) =>
                edit({ ...draft, currency: e.target.value.toUpperCase() })
              }
            />
          </label>
          <label>
            Brand color
            <input
              disabled={!access.editTools}
              type="color"
              value={String(draft.branding?.primaryColor ?? "#563cb8")}
              onChange={(e) =>
                edit({
                  ...draft,
                  branding: { ...draft.branding, primaryColor: e.target.value },
                })
              }
            />
          </label>
          <SchemaSection
            disabled={!access.editTools}
            label="Brand settings"
            name="branding"
            value={draft.branding ?? {}}
            change={(branding) =>
              edit({ ...draft, branding: branding as Config["branding"] })
            }
          />
          <SchemaSection
            disabled={!access.editTools}
            label="Result content"
            name="results"
            value={draft.results ?? {}}
            change={(results) =>
              edit({ ...draft, results: results as Config["results"] })
            }
          />
          <SchemaSection
            disabled={!access.editTools}
            label="Lead capture and consent"
            name="leadCapture"
            value={draft.leadCapture ?? {}}
            change={(leadCapture) =>
              edit({
                ...draft,
                leadCapture: leadCapture as Config["leadCapture"],
              })
            }
          />
        </section>
      )}
      {tab === "Rules" && (
        <section className="panel lib-card">
          <h2>Deterministic rules</h2>
          <p>
            Changes are validated by the server before saving. Test boundary
            values in Customer test.
          </p>
          {[
            "pricing",
            "derivedVariables",
            "lookupTables",
            "validationRules",
            "decisionRules",
          ].map((key) => (
            <SchemaSection
              disabled={!access.editTools}
              key={key}
              label={key}
              name={key}
              value={draft[key] ?? (key === "pricing" ? {} : [])}
              change={(value) => edit({ ...draft, [key]: value })}
            />
          ))}
        </section>
      )}
      {tab === "Versions" && (
        <section className="panel lib-card">
          <h2>Saved versions</h2>
          {detail.versions.map((v) => (
            <div key={v.id}>
              <p>Version {v.versionNumber}</p>
              <Button
                disabled={!access.editTools || busy || dirty || conflict}
                onClick={async () => {
                  if (
                    await ask({
                      title: "Restore saved version?",
                      description:
                        "Current saved draft content will be replaced. Your published tool will stay unchanged.",
                      label: "Restore version",
                    })
                  )
                    void checkpoint(v.versionNumber);
                }}
              >
                Restore version {v.versionNumber}
              </Button>
            </div>
          ))}
        </section>
      )}
      {tab === "Customer test" && (
        <section
          className="panel lib-card"
          style={{ maxWidth: device === "Mobile" ? 420 : 1000 }}
        >
          <Dropdown
            label="Preview device"
            value={device}
            options={["Desktop", "Mobile"]}
            onChange={setDevice}
          />
          <h2>{String(draft.results?.headline ?? "Your estimate")}</h2>
          <p>Simulation does not record leads, analytics or billing usage.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              warn("");
              try {
                const inputs = Object.fromEntries(
                  draft.fields.map((f) => [
                    f.id,
                    ["number", "range"].includes(f.type)
                      ? Number(values[f.id] ?? f.defaultValue ?? 0)
                      : f.type === "boolean"
                        ? (values[f.id] ?? String(f.defaultValue)) === "true"
                        : f.type === "multi_select"
                          ? (values[f.id] ?? "").split(",").filter(Boolean)
                          : (values[f.id] ?? f.defaultValue ?? ""),
                  ]),
                );
                const value = await api<{
                  total: number;
                  currency: string;
                  validationErrors: { message: string }[];
                  decisions: { label: string }[];
                }>(path + "/simulate", "POST", {
                  inputs,
                  configOverride: draft,
                });
                show(
                  value.validationErrors.length
                    ? value.validationErrors.map((e) => e.message).join(" · ")
                    : value.decisions.length
                      ? value.decisions.map((d) => d.label).join(" · ")
                      : new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: value.currency,
                          minimumFractionDigits: Number(
                            draft.pricing?.decimals ?? 2,
                          ),
                          maximumFractionDigits: Number(
                            draft.pricing?.decimals ?? 2,
                          ),
                        }).format(value.total),
                );
              } catch (e) {
                warn(reason(e));
              }
            }}
          >
            {draft.fields.map((f) => (
              <label key={f.id}>
                {f.label}
                {f.type === "boolean" ? (
                  <Dropdown
                    label={f.label}
                    value={values[f.id] ?? String(f.defaultValue ?? false)}
                    options={["false", "true"]}
                    onChange={(v) => setValues({ ...values, [f.id]: v })}
                  />
                ) : (
                  <input
                    required={f.required}
                    type={
                      ["number", "range"].includes(f.type) ? "number" : "text"
                    }
                    step="any"
                    value={values[f.id] ?? String(f.defaultValue ?? "")}
                    onChange={(e) =>
                      setValues({ ...values, [f.id]: e.target.value })
                    }
                  />
                )}
              </label>
            ))}
            <Button type="submit">Run customer test</Button>
          </form>
          <output aria-live="polite">{result}</output>
        </section>
      )}
    </main>
  );
}
