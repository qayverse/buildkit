"use client";
import { ConnectedAssistant } from "../resources/assistant";
import { QuoteOptions } from "../quote-options";
import { optionPrice } from "../../public-runtime/option-price";
import { ManualEditor, manualProblem } from "./manual";
import { PriceEditor, simplePrice } from "./price-editor";
import type { Config, Field } from "./page-types";
import { useUnsavedDraft } from "./unsaved";
import { useWorkspaceRefresh } from "../refresh";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFeedback, useNotice } from "../../feedback";
import { WorkspaceAccess, type Access } from "../access";
import { BrandSettings, DeviceSwitch } from "./appearance";
import { SchemaSection } from "./schema-section";
import {
  ArrowUp,
  Trash2,
  Plus,
  Undo2,
  Redo2,
  RotateCcw,
  LoaderCircle,
  CloudCheck,
} from "lucide-react";
import { Button, Loader, FetchError, SectionSwitch } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, reason, Failure } from "../../onboarding/store";
import "../../library/library.css";
import "../../builder/studio.css";

function LeadCaptureSettings({
  workspace,
  wedding,
  value,
  disabled,
  onChange,
}: {
  workspace: string;
  wedding?: boolean;
  value: Record<string, unknown>;
  disabled: boolean;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const enabled = value.enabled !== false;
  const channel = String(value.channel ?? "inbox");
  const update = (patch: Record<string, unknown>) =>
    onChange({
      ...value,
      ...patch,
      ...(patch.channel === "inbox" ? { whatsappNumber: null } : {}),
    });
  return (
    <section className="lead-settings">
      <h3>Lead capture</h3>
      <label className="check">
        <input
          type="checkbox"
          disabled={disabled}
          checked={enabled}
          onChange={(event) => update({ enabled: event.target.checked })}
        />
        Collect quote requests
      </label>
      <p>
        {enabled
          ? "Choose how customers can request a quote after calculating."
          : "Visitors can calculate estimates without a contact form."}
      </p>
      {enabled && (
        <>
          {!(value.direct && channel === "whatsapp") && (
            <label>
              Consent message
              <textarea
                disabled={disabled}
                required
                maxLength={300}
                rows={3}
                value={String(
                  value.consentText ??
                    "I agree to be contacted regarding this estimate.",
                )}
                onChange={(event) =>
                  update({
                    consentText: event.target.value,
                    requireConsent: true,
                  })
                }
              />
            </label>
          )}
          {wedding ? (
            <>
              <Dropdown
                label="How customers request a quote"
                disabled={disabled}
                value={channel}
                options={[
                  { value: "inbox", label: "Form only" },
                  { value: "whatsapp", label: "WhatsApp only" },
                  { value: "both", label: "WhatsApp and form" },
                ]}
                onChange={(channel) => update({ channel, direct: true })}
              />
              {channel !== "inbox" && (
                <label>
                  Business WhatsApp number with country code
                  <input
                    type="tel"
                    maxLength={24}
                    disabled={disabled}
                    placeholder="+92..."
                    value={String(value.whatsappNumber ?? "")}
                    onChange={(e) =>
                      update({
                        direct: true,
                        whatsappNumber: e.target.value || null,
                      })
                    }
                  />
                  <small>
                    WhatsApp opens a prepared message. Only submitted forms
                    appear in Leads. Publish the updated version to apply
                    changes.
                  </small>
                </label>
              )}
            </>
          ) : (
            <Dropdown
              label="Contact channel"
              disabled={disabled}
              options={[
                { value: "inbox", label: "Leads inbox" },
                {
                  value: "whatsapp",
                  label: "WhatsApp · Coming soon",
                  disabled: true,
                },
                {
                  value: "both",
                  label: "Inbox + WhatsApp · Coming soon",
                  disabled: true,
                },
              ]}
              value={channel}
              onChange={(channel) => update({ channel })}
            />
          )}
          <p>
            Get Slack alerts for new inquiries across this workspace.{" "}
            <Link
              href={
                "/workspaces/settings?workspace=" +
                workspace +
                "&tab=integrations"
              }
              target="_blank"
              rel="noopener"
            >
              Set up Slack webhook ↗
            </Link>
          </p>
        </>
      )}
      <small>Save a version and publish it to update the live tool.</small>
    </section>
  );
}
type Detail = {
  templateId?: string;
  id: string;
  name: string;
  revision: number;
  config: Config;
  versions: { id: string; versionNumber: number; config: Config }[];
};
export default function ConnectedBuilder() {
  return (
    <WorkspaceAccess>{(access) => <Builder access={access} />}</WorkspaceAccess>
  );
}
function Builder({ access }: { access: Access }) {
  const router = useRouter();
  const [attempt, retry] = useState(0);
  const [path, setPath] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [draft, setDraft] = useState<Config>();
  const [saved, setSaved] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [selected, select] = useState("");
  const [section, setTab] = useState("");
  const simple = !!draft && !draft.manual && simplePrice(draft);
  const tab =
    section === "Prices" && !simple
      ? "Fields"
      : section || (simple ? "Prices" : "Fields");
  const [canRemove, setCanRemove] = useState<boolean>();
  const [extras, chooseExtras] = useState<string[]>([]);
  const [simulating, setSimulating] = useState(false);
  const [device, setDevice] = useState("Desktop");
  const [values, setValues] = useState<Record<string, string>>({});
  const [previewError, setPreviewError] = useState("");
  const [result, show] = useState("");
  const [message, tell] = useState("");
  const [past, remember] = useState<Config[]>([]),
    [future, forward] = useState<Config[]>([]);
  const { confirm: ask } = useFeedback();
  useNotice(message);
  const revision = useRef(0);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const discarding = useRef(false);
  const [confirming, setConfirming] = useState(false);
  async function load(target = path) {
    try {
      const value = await api<Detail>(target);
      revision.current = value.revision;
      setDetail(value);
      setDraft(value.config);
      setSaved(JSON.stringify(value.config));
      setConflict(false);
      show("");
      setValues({});
      setPreviewError("");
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
      if (params.get("view") === "preview") setTab("Live preview");
      const target = "/" + workspace + "/widgets/" + id;
      return { target, value: await api<Detail>(target) };
    }
    fetchDraft()
      .then(({ target, value }) => {
        if (active) {
          setPath(target);
          revision.current = value.revision;
          setDetail(value);
          select(value.config.fields[0]?.id ?? "");
          setDraft(value.config);
          show("");
          setValues({});
          setSaved(JSON.stringify(value.config));
        }
      })
      .catch((e) => {
        if (active) warn(e instanceof Failure ? reason(e) : e.message);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (
      !path ||
      (tab !== "Appearance" && tab !== "Live preview") ||
      canRemove !== undefined
    )
      return;
    const controller = new AbortController();
    api<{ demo?: boolean; planTier: string; brandingRemoval?: boolean }>(
      "/" + path.split("/")[1] + "/usage",
      "GET",
      undefined,
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted)
          setCanRemove(
            (data.demo || ["business", "agency", "white_label"].includes(data.planTier)) &&
              data.brandingRemoval !== false,
          );
      })
      .catch(() => {
        if (!controller.signal.aborted) setCanRemove(false);
      });
    return () => controller.abort();
  }, [path, tab, canRemove]);
  const issue = draft ? manualProblem(draft) : "";
  const invalidPrice =
    !!issue ||
    (simple &&
      [draft?.pricing?.unitRate, draft?.pricing?.baseFee].some(
        (rate) =>
          typeof rate !== "number" || !Number.isFinite(rate) || rate < 0,
      ));
  const dirty = !!draft && JSON.stringify(draft) !== saved;
  useWorkspaceRefresh(() => {
    if (busy || inFlight.current || dirty) {
      tell("Save or discard your changes before refreshing the draft.");
      return;
    }
    if (path) void load();
    else retry((n) => n + 1);
  });
  useUnsavedDraft(dirty);
  async function save() {
    const config = draft;
    if (
      !dirty ||
      invalidPrice ||
      busy ||
      !access.editTools ||
      !config ||
      discarding.current ||
      inFlight.current ||
      conflict
    )
      return;
    inFlight.current = true;
    setSaving(true);
    wait(true);
    warn("");
    try {
      const validation = await api<{
        valid: boolean;
        errors: { message: string }[];
      }>(path + "/validate-rules", "POST", config);
      if (!validation.valid)
        throw new Error(validation.errors.map((e) => e.message).join(" · "));
      const revisionAtSave = revision.current;
      const saveDraft = (method: "PUT" | "PATCH") =>
        api<Detail>(path + "/draft", method, config, revisionAtSave);
      const value = await saveDraft("PUT").catch((error: unknown) => {
        // Older API deployments accept the same full config only via PATCH.
        if (error instanceof Failure && [404, 405].includes(error.status))
          return saveDraft("PATCH");
        throw error;
      });
      revision.current = value.revision;
      setDetail(value);
      setDraft(value.config);
      setSaved(JSON.stringify(value.config));
      tell("All changes saved");
    } catch (e) {
      if (e instanceof Failure) {
        setConflict(e.status === 409);
        warn(reason(e));
      } else warn(e instanceof Error ? e.message : "Unable to save draft");
    } finally {
      inFlight.current = false;
      setSaving(false);
      wait(false);
    }
  }
  async function discardChanges() {
    if (
      !access.editTools ||
      !detail ||
      !dirty ||
      busy ||
      conflict ||
      simulating ||
      inFlight.current ||
      discarding.current
    )
      return;
    discarding.current = true;
    setConfirming(true);
    wait(true);
    try {
      if (
        !(await ask({
          title: "Discard unsaved changes?",
          description:
            "Restore the last saved draft of “" +
            detail.name +
            "”? This clears your undo and redo history. Saved versions and the live tool will stay unchanged.",
          label: "Discard changes",
          danger: true,
        }))
      )
        return;
      const restored = detail.config;
      setDraft(restored);
      setSaved(JSON.stringify(restored));
      select(
        restored.fields.find((field) => field.id === selected)?.id ??
          restored.fields[0]?.id ??
          "",
      );
      remember([]);
      forward([]);
      setValues({});
      setPreviewError("");
      show("");
      warn("");
      tell("Unsaved changes discarded.");
    } finally {
      discarding.current = false;
      setConfirming(false);
      wait(false);
    }
  }
  function edit(next: Config) {
    if (!access.editTools || !draft) return;
    remember([...past.slice(-39), draft]);
    forward([]);
    if (next.manual && next.fields !== draft.fields) setValues({});
    setDraft(next);
    tell("");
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
      <main className="lib tool-editor">
        {error ? (
          <FetchError
            message={error}
            retry={() => {
              warn("");
              retry((n) => n + 1);
            }}
          />
        ) : (
          <Loader label="Loading tool" />
        )}
        <Link href="/workspaces">Workspaces</Link>
      </main>
    );
  function updateRate(config: Config, id: string, value: string) {
    const derivedVariables = config.derivedVariables?.map((v) =>
      v.id === id ? { ...v, formula: value } : v,
    );
    const amount = (key: string) =>
      Number(derivedVariables?.find((v) => v.id === key)?.formula);
    const fields = config.fields.map((f) => {
      const linked =
        f.id + "Fee" === id ||
        (f.id === "lights" && id === "lightingFee") ||
        (id === "arrayFee" && f.id === "extra");
      const materials =
        f.id === "supplies" &&
        ["attendanceRate", "withMaterialsRate"].includes(id);
      if (!linked && !materials) return f;
      const delta = materials
        ? amount("withMaterialsRate") - amount("attendanceRate")
        : Number(value);
      return {
        ...f,
        label: f.label.replace(
          / \([+-](?:Rs\. |\$)[^)]*\)$/,
          () =>
            " (" +
            (delta < 0 ? "-" : "+") +
            (config.currency === "PKR" ? "Rs. " : "$") +
            Math.abs(delta).toLocaleString("en-US", {
              maximumFractionDigits: 2,
            }) +
            (materials ? " per person" : "") +
            ")",
        ),
      };
    });
    edit({ ...config, fields, derivedVariables });
  }
  const currentVersion = detail.versions.find(
    (v) => JSON.stringify(v.config) === JSON.stringify(detail.config),
  );
  async function review(tool: Detail) {
    if (dirty || busy || conflict || inFlight.current) return;
    inFlight.current = true;
    wait(true);
    try {
      const version =
        currentVersion ??
        (await api<Detail["versions"][number]>(
          path + "/checkpoints",
          "POST",
          {},
        ));
      if (JSON.stringify(version.config) !== JSON.stringify(tool.config)) {
        setConflict(true);
        warn(
          "This draft changed before review. Load the latest saved version and check the prices.",
        );
        return;
      }
      router.push(
        "/publishing?workspace=" +
          path.split("/")[1] +
          "&tool=" +
          tool.id +
          "&review=" +
          version.id,
      );
    } catch (e) {
      warn(reason(e));
    } finally {
      inFlight.current = false;
      wait(false);
    }
  }
  const field = draft.fields.find((f) => f.id === selected);
  return (
    <main className="lib tool-editor">
      <div className="lib-head">
        <div>
          <small>Workspace builder · Revision {detail.revision}</small>
          <h1>{detail.name}</h1>
          <p>
            Save changes manually. Your live tool stays unchanged until you
            publish a version.
          </p>
        </div>
        <div className="lib-actions">
          <Button
            variant="outline"
            disabled={
              dirty ||
              busy ||
              conflict ||
              (!currentVersion && !access.editTools)
            }
            title={
              dirty
                ? "Save or discard your changes before reviewing."
                : undefined
            }
            onClick={() => review(detail)}
          >
            {currentVersion
              ? "Review version " + currentVersion.versionNumber
              : "Save version & review"}
          </Button>
          {access.editTools && (
            <Button
              variant="outline"
              disabled={!dirty || busy || conflict || simulating}
              onClick={discardChanges}
              title="Restore the last saved draft"
            >
              <RotateCcw size={16} />
              Discard changes
            </Button>
          )}
          {access.editTools && (
            <Button
              className="draft-save"
              aria-busy={!!saving}
              disabled={busy || !dirty || conflict || invalidPrice}
              onClick={() => save()}
            >
              {saving ? (
                <>
                  <LoaderCircle
                    className="draft-spinner"
                    size={16}
                    aria-hidden="true"
                  />
                  Saving…
                </>
              ) : dirty ? (
                "Save changes"
              ) : (
                <>
                  <CloudCheck size={17} aria-hidden="true" />
                  Saved
                </>
              )}
            </Button>
          )}
        </div>
      </div>
      {!access.editTools && (
        <p>
          Your role has view-only access to this draft. You can inspect settings
          and try the live preview.
        </p>
      )}
      {invalidPrice && (
        <p role="alert">
          {issue ||
            "Enter a price and fixed fee of zero or more before saving."}
        </p>
      )}
      <p role="status">
        <span className={"bk-badge " + (dirty ? "draft" : "published")}>
          {confirming
            ? "Unsaved changes"
            : busy
              ? "Saving…"
              : dirty
                ? "Unsaved changes"
                : message || "All changes saved"}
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
      <div className="lib-filters editor-bar">
        <SectionSwitch
          label="Editor section"
          value={tab}
          options={[
            ...(simple ? ["Prices"] : []),
            "Fields",
            "Appearance",
            ...(draft.manual ? [] : ["Rules"]),
            ...(access.editTools ? ["AI assistant"] : []),
            "Versions",
            "Live preview",
          ]}
          onChange={setTab}
        />

        {tab === "Live preview" && (
          <DeviceSwitch device={device} change={setDevice} />
        )}
        <Button
          variant="quiet"
          disabled={!access.editTools || !past.length || busy || conflict}
          onClick={() => {
            forward([draft, ...future].slice(0, 40));
            show("");
            setValues({});
            setPreviewError("");
            setDraft(past[past.length - 1]);
            remember(past.slice(0, -1));
            warn("");
          }}
        >
          <Undo2 size={16} /> Undo
        </Button>
        <Button
          variant="quiet"
          disabled={!access.editTools || !future.length || busy || conflict}
          onClick={() => {
            remember([...past, draft]);
            show("");
            setValues({});
            setPreviewError("");
            setDraft(future[0]);
            forward(future.slice(1));
            warn("");
          }}
        >
          <Redo2 size={16} /> Redo
        </Button>
      </div>
      {tab === "AI assistant" &&
        access.editTools &&
        (dirty || busy || conflict || simulating ? (
          <section className="panel lib-card">
            <h2>Review your draft first</h2>
            <p>
              Finish saving or discard pending changes so the assistant works
              from your latest saved version.
            </p>
          </section>
        ) : (
          <ConnectedAssistant
            key={detail.id + ":" + detail.revision}
            workspace={path.split("/")[1]}
            tool={detail.id}
            revision={detail.revision}
            original={draft}
            onApplied={(next) => {
              edit(next);
              setValues({});
              chooseExtras([]);
              setTab("Live preview");
              tell(
                "Previewing suggested changes. Save changes to keep them or discard to restore the original.",
              );
            }}
          />
        ))}
      {tab === "Prices" && simple && (
        <PriceEditor
          draft={draft}
          path={path}
          disabled={!access.editTools || busy || conflict}
          edit={edit}
          customize={() => {
            select(draft.fields[0].id);
            setTab("Fields");
          }}
        />
      )}
      {tab === "Fields" &&
        draft.derivedVariables?.some((v) =>
          /^\d*(?:\.\d*)?$/.test(v.formula),
        ) && (
          <section className="panel lib-card">
            <h2>Rates and limits · {draft.currency}</h2>
            <p>
              Replace the sample values, then check a typical order in Live
              preview.
            </p>
            <fieldset
              className="venue-rates"
              disabled={!access.editTools || busy || conflict}
            >
              {draft.derivedVariables.map((v) =>
                !/^\d*(?:\.\d*)?$/.test(v.formula) ? null : (
                  <label key={v.id}>
                    {v.id
                      .replace(/([A-Z])/g, " $1")
                      .replace(/^./, (x) => x.toUpperCase())}
                    <input
                      type="number"
                      min="0"
                      max="100000000"
                      step="0.01"
                      value={v.formula}
                      onChange={(e) => updateRate(draft, v.id, e.target.value)}
                    />
                  </label>
                ),
              )}
            </fieldset>
          </section>
        )}
      {draft.wedding === true && tab === "Fields" && (
        <section className="panel lib-card">
          <h2>Venue rates · PKR</h2>
          <p>
            Replace the sample rates and enter your WhatsApp number under
            Appearance before publishing.
          </p>
          <Link href={"/workspaces/resources?workspace=" + path.split("/")[1]}>
            Upload a menu or rate card
          </Link>
          <a href="/noor-marquee-rates.csv" download>
            Download sample menu (CSV)
          </a>
          <fieldset
            disabled={busy || !access.editTools}
            className="venue-rates"
          >
            <label>
              Hall hire
              <input
                type="number"
                min="0"
                value={Number(draft.pricing?.baseFee ?? 0)}
                onChange={(e) =>
                  edit({
                    ...draft,
                    pricing: {
                      ...draft.pricing,
                      baseFee: Number(e.target.value),
                    },
                  })
                }
              />
            </label>
            {draft.fields
              .filter((f) => ["menu", "extras"].includes(f.id))
              .map((f) =>
                f.options?.map((o) => (
                  <label key={o.value}>
                    {o.label}
                    {f.id === "menu" ? " per guest" : ""}
                    <input
                      type="number"
                      min="0"
                      value={o.priceDelta ?? 0}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          fields: draft.fields.map((x) =>
                            x === f
                              ? {
                                  ...x,
                                  options: x.options?.map((y) =>
                                    y === o
                                      ? {
                                          ...y,
                                          priceDelta: Number(e.target.value),
                                        }
                                      : y,
                                  ),
                                }
                              : x,
                          ),
                        })
                      }
                    />
                  </label>
                )),
              )}
          </fieldset>
        </section>
      )}
      {tab === "Fields" && draft.manual && (
        <ManualEditor
          draft={draft}
          edit={edit}
          disabled={busy || conflict || !access.editTools}
        />
      )}
      {tab === "Fields" && !draft.manual && (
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
                  sections: draft.sections?.map((section, index) =>
                    index === (draft.sections?.length ?? 0) - 1
                      ? { ...section, fieldIds: [...section.fieldIds, id] }
                      : section,
                  ),
                });
                select(id);
              }}
            >
              <Plus size={16} /> Add question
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
                <div className="question-actions">
                  <Button
                    variant="outline"
                    disabled={
                      !access.editTools || draft.fields.indexOf(field) === 0
                    }
                    onClick={() => {
                      const i = draft.fields.indexOf(field);
                      if (i > 0) {
                        const fields = [...draft.fields];
                        [fields[i - 1], fields[i]] = [fields[i], fields[i - 1]];
                        edit({ ...draft, fields });
                      }
                    }}
                  >
                    <ArrowUp size={16} /> Move question up
                  </Button>
                  <Button
                    variant="danger"
                    disabled={!access.editTools || draft.fields.length <= 1}
                    onClick={async () => {
                      if (
                        !(await ask({
                          title: "Remove question?",
                          description:
                            "Remove “" +
                            field.label +
                            "” from the draft? Review any rules that reference this question.",
                          label: "Remove question",
                          danger: true,
                        }))
                      )
                        return;
                      const fields = draft.fields.filter(
                        (f) => f.id !== field.id,
                      );
                      edit({
                        ...draft,
                        fields,
                        sections: draft.sections?.map((section) => ({
                          ...section,
                          fieldIds: section.fieldIds.filter(
                            (id) => id !== field.id,
                          ),
                        })),
                      });
                      select(fields[0]?.id ?? "");
                    }}
                  >
                    <Trash2 size={16} /> Remove question
                  </Button>
                </div>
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
          <h2>Appearance</h2>
          {!draft.manual && (
            <>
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
            </>
          )}{" "}
          <BrandSettings
            disabled={!access.editTools}
            branding={draft.branding ?? {}}
            canRemove={canRemove}
            workspace={path.split("/")[1]}
            change={(branding) => edit({ ...draft, branding })}
          />
          {!draft.manual && (
            <SchemaSection
              disabled={!access.editTools}
              label="Result content"
              name="results"
              value={draft.results ?? {}}
              change={(results) =>
                edit({ ...draft, results: results as Config["results"] })
              }
            />
          )}
          <LeadCaptureSettings
            wedding={
              !!draft.manual ||
              draft.wedding === true ||
              detail.templateId === "event-budget" ||
              detail.templateId === "solar-package-demo"
            }
            workspace={path.split("/")[1]}
            value={draft.leadCapture ?? {}}
            disabled={!access.editTools}
            onChange={(leadCapture) => edit({ ...draft, leadCapture })}
          />
        </section>
      )}
      {tab === "Rules" && (
        <section className="panel lib-card">
          <h2>Advanced rules</h2>
          {simple && (
            <p>
              For a price per unit and fixed fee, use Prices. Changing how the
              total is calculated can move this tool to advanced editing.
            </p>
          )}
          <p>
            Changes are validated by the server before saving. Test boundary
            values in Live preview.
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
              label={key
                .replace(/([A-Z])/g, " $1")
                .toLowerCase()
                .replace(/^./, (c) => c.toUpperCase())}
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
          <Button
            variant="outline"
            disabled={!access.editTools || busy || dirty || conflict}
            onClick={() => checkpoint()}
          >
            Save version
          </Button>
          {!detail.versions.length && (
            <p>Save a version to create your first restore point.</p>
          )}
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
      {tab === "Live preview" && (
        <section
          className="panel lib-card editor-preview"
          style={{
            width: "100%",
            maxWidth:
              device === "Mobile" ? 390 : device === "Tablet" ? 768 : 1100,
            accentColor: String(draft.branding?.accentColor ?? "#2563EB"),
          }}
        >
          <small>DEMO · {device}</small>
          <h2>{String(draft.results?.headline ?? "Your estimate")}</h2>
          <p>Simulation does not record leads, analytics or billing usage.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              warn("");
              try {
                if (simulating) return;
                if (issue) {
                  setPreviewError(issue);
                  return;
                }
                setPreviewError("");
                setSimulating(true);
                show("");
                const inputs = Object.fromEntries(
                  draft.fields
                    .filter(
                      (f) =>
                        !draft.manual || f.type !== "number" || !!values[f.id],
                    )
                    .map((f) => [
                      f.id,
                      ["number", "range"].includes(f.type)
                        ? Number(values[f.id] ?? f.defaultValue ?? 0)
                        : f.type === "boolean"
                          ? (values[f.id] ?? String(f.defaultValue)) === "true"
                          : f.type === "multi_select"
                            ? (values[f.id] ?? String(f.defaultValue ?? ""))
                                .split(",")
                                .filter(Boolean)
                            : (values[f.id] ?? f.defaultValue ?? ""),
                    ]),
                );
                const value = await api<{
                  total: number;
                  breakdown?: { label: string; amount: number }[];
                  derivedValues?: { sampleKW?: number };
                  currency: string;
                  validationErrors: { message: string }[];
                  decisions: {
                    label: string;
                    outcomeType: string;
                    explanation: string;
                  }[];
                }>(path + "/simulate", "POST", {
                  inputs,
                  configOverride: draft,
                  acceptedAddonIds: extras,
                });
                show(
                  value.validationErrors.length
                    ? value.validationErrors.map((e) => e.message).join(" · ")
                    : value.decisions.some((d) => d.outcomeType !== "addon")
                      ? value.decisions
                          .filter((d) => d.outcomeType !== "addon")
                          .map((d) => d.label + " — " + d.explanation)
                          .join(" · ")
                      : (value.derivedValues?.sampleKW
                          ? value.derivedValues.sampleKW +
                            " kW sample package · "
                          : "") +
                        new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: value.currency,
                          minimumFractionDigits: Number(
                            draft.pricing?.decimals ?? 2,
                          ),
                          maximumFractionDigits: Number(
                            draft.pricing?.decimals ?? 2,
                          ),
                        }).format(value.total) +
                        (draft.manual &&
                        draft.results?.showBreakdown &&
                        value.breakdown?.length
                          ? " · " +
                            value.breakdown
                              .map(
                                (line) =>
                                  line.label +
                                  " = " +
                                  line.amount.toLocaleString("en-US"),
                              )
                              .join(" · ")
                          : ""),
                );
              } catch (e) {
                setPreviewError(reason(e));
              } finally {
                setSimulating(false);
              }
            }}
            onChange={() => show("")}
          >
            <fieldset disabled={simulating} className="preview-fields">
              {draft.fields.map((f) => {
                const value = values[f.id] ?? String(f.defaultValue ?? "");
                const update = (v: string) => {
                  setValues((old) => ({ ...old, [f.id]: v }));
                  show("");
                  setPreviewError("");
                };
                if (f.type === "boolean")
                  return (
                    <label key={f.id} className="check">
                      <input
                        type="checkbox"
                        checked={value === "true"}
                        onChange={(e) => update(String(e.target.checked))}
                      />
                      {f.label}
                    </label>
                  );
                const price = (amount?: number) =>
                  optionPrice(
                    amount,
                    draft.currency,
                    f.chargeBy,
                    draft.fields,
                    draft.wedding === true && f.id === "menu",
                  );
                if (f.type === "select" && f.options?.length)
                  return (
                    <Dropdown
                      key={f.id}
                      label={f.label + (f.required ? " *" : "")}
                      required={f.required}
                      value={value}
                      disabled={simulating}
                      onChange={update}
                      options={[
                        ...(!f.required
                          ? [{ value: "", label: "No selection" }]
                          : []),
                        ...f.options.map((o) => ({
                          value: o.value,
                          label: [o.label, price(o.priceDelta)]
                            .filter(Boolean)
                            .join(" · "),
                        })),
                      ]}
                    />
                  );
                if (
                  (f.type === "radio" || f.type === "multi_select") &&
                  f.options?.length
                ) {
                  return (
                    <QuoteOptions
                      key={f.id}
                      f={f}
                      value={value}
                      update={update}
                      disabled={simulating}
                      price={price}
                      wedding={draft.wedding === true}
                    />
                  );
                }
                return (
                  <label key={f.id}>
                    {f.label}
                    <input
                      required={f.required}
                      type={
                        f.calendar || (draft.wedding && f.id === "date")
                          ? "date"
                          : ["number", "range"].includes(f.type)
                            ? "number"
                            : "text"
                      }
                      min={f.min}
                      max={f.max}
                      step="any"
                      value={value}
                      onChange={(e) => update(e.target.value)}
                    />
                  </label>
                );
              })}
            </fieldset>
            {Array.isArray(draft.decisionRules) &&
              draft.decisionRules
                .filter((r) => r.outcomeType === "addon")
                .map((r) => (
                  <label key={r.id}>
                    <input
                      type="checkbox"
                      disabled={simulating}
                      checked={extras.includes(r.id)}
                      onChange={(e) => {
                        show("");
                        chooseExtras(
                          e.target.checked
                            ? [...extras, r.id]
                            : extras.filter((id) => id !== r.id),
                        );
                      }}
                    />
                    Include {r.label} when available · {draft.currency}{" "}
                    {r.priceDelta ?? 0}
                  </label>
                ))}
            {previewError && <p role="alert">{previewError}</p>}
            <button
              type="submit"
              className="bk-button solid"
              disabled={simulating}
              style={{
                backgroundColor: String(
                  draft.branding?.primaryColor ?? "#111827",
                ),
                color: "white",
              }}
            >
              {simulating
                ? "Calculating…"
                : draft.results?.kind
                  ? "Show my result"
                  : "Calculate estimate"}
            </button>
          </form>
          {result && (
            <output
              aria-live="polite"
              style={{
                borderInlineStart:
                  "4px solid " +
                  String(draft.branding?.accentColor ?? "#2563EB"),
                paddingInlineStart: 14,
              }}
            >
              {result}
            </output>
          )}
          {(!canRemove || draft.branding?.showPoweredBy !== false) && (
            <small className="builder-attribution">Powered by BuildKit</small>
          )}
        </section>
      )}
    </main>
  );
}
