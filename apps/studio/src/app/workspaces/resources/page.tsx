"use client";
import {
  FileSpreadsheet,
  FolderOpen,
  UploadCloud,
  Download,
  ShieldCheck,
  Layers3,
} from "lucide-react";
import { useWorkspaceRefresh } from "../refresh";
import { Dropdown } from "../../dropdown";
import { useNotice } from "../../feedback";
import { WorkspaceAccess, type Access } from "../access";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../controls";
import { api, isId, reason } from "../../onboarding/store";
import { ConnectedAssistant } from "./assistant";
import "../../library/library.css";
import "../../resources/resources.css";
type Rate = {
  id: string;
  label: string;
  unit: string;
  rate: number;
  confidence: string;
  sourceRef?: string;
};
type Job = {
  id: string;
  status: string;
  filename: string;
  errorMessage: string | null;
  extractedVersion: {
    id: string;
    versionNumber: number;
    extractedRates: Rate[];
    confidenceFlags: { itemId: string; reason: string }[];
  } | null;
};
type Card = {
  id: string;
  name: string;
  currentVersion: number;
  versions?: { versionNumber: number; status: string }[];
};
type ToolChoice = {
  id: string;
  name: string;
  revision: number;
  status: string;
};
export default function ConnectedResources() {
  return (
    <WorkspaceAccess>
      {(access) => <ConnectedResourcesContent access={access} />}
    </WorkspaceAccess>
  );
}
function ConnectedResourcesContent({ access }: { access: Access }) {
  const [dragging, drag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [attempt, retry] = useState(0);
  const [workspace, setWorkspace] = useState(""),
    [cards, setCards] = useState<Card[]>([]),
    [job, setJob] = useState<Job>(),
    [rows, edit] = useState<Rate[]>([]),
    [approved, approve] = useState(false),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [progress, setProgress] = useState(0),
    [message, tell] = useState(""),
    [replace, setReplace] = useState(""),
    [diff, showDiff] = useState("");
  useNotice(message);
  const [tools, setTools] = useState<ToolChoice[]>([]);
  const [toolCursor, setToolCursor] = useState<string | null>(null);
  const [selectedTool, selectTool] = useState("");
  const [toolError, setToolError] = useState("");
  const [loadingTools, setLoadingTools] = useState(false);
  const targetTool = tools.find((tool) => tool.id === selectedTool);
  const toolRequest = useRef<AbortController | null>(null);
  async function loadTools(cursor?: string) {
    toolRequest.current?.abort();
    const controller = new AbortController();
    toolRequest.current = controller;
    setLoadingTools(true);
    setToolError("");
    try {
      const result = await api<{
        items: ToolChoice[];
        nextCursor: string | null;
      }>(
        `/${workspace}/widgets?limit=50${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
        "GET",
        undefined,
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setTools((previous) =>
        cursor
          ? [
              ...previous,
              ...result.items.filter(
                (tool) => !previous.some((saved) => saved.id === tool.id),
              ),
            ]
          : result.items,
      );
      setToolCursor(result.nextCursor);
    } catch (error) {
      if (!controller.signal.aborted) setToolError(reason(error));
    } finally {
      if (!controller.signal.aborted) setLoadingTools(false);
    }
  }
  const upload = useRef<XMLHttpRequest | null>(null);
  useWorkspaceRefresh(() => {
    if (!workspace || busy) return;
    void library().catch((e) => warn(reason(e)));
    void loadTools();
  });
  function applyJob(value: Job) {
    setJob(value);
    if (value.extractedVersion) edit(value.extractedVersion.extractedRates);
  }
  async function library(id = workspace) {
    const result = await api<{ items: Card[] }>("/" + id + "/rate-cards");
    setCards(result.items);
  }
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(location.search),
      id = params.get("workspace") ?? "",
      jobId = params.get("job");
    async function load() {
      if (!isId(id)) throw Error();
      const result = await api<{ items: Card[] }>("/" + id + "/rate-cards");
      const saved =
        jobId && isId(jobId)
          ? await api<Job>("/" + id + "/rate-cards/jobs/" + jobId)
          : undefined;
      return { result, saved };
    }
    load()
      .then(({ result, saved }) => {
        if (active) {
          warn("");
          setWorkspace(id);
          setCards(result.items);
          if (saved) applyJob(saved);
        }
      })
      .catch(() => {
        if (active)
          warn("Choose a workspace you can edit to open its resource library.");
      });
    return () => {
      active = false;
      upload.current?.abort();
      toolRequest.current?.abort();
    };
  }, [attempt]);
  const jobId = job?.id,
    jobStatus = job?.status;
  useEffect(() => {
    if (!jobId || !["queued", "processing"].includes(jobStatus ?? "")) return;
    let active = true,
      reading = false,
      attempts = 0;
    const timer = setInterval(async () => {
      if (reading) return;
      reading = true;
      try {
        const value = await api<Job>(
          "/" + workspace + "/rate-cards/jobs/" + jobId,
        );
        if (active) {
          applyJob(value);
          attempts++;
          if (attempts >= 60) {
            clearInterval(timer);
            warn(
              "Processing is taking longer than expected. Your upload is saved. Reload this page to check its progress.",
            );
          }
        }
      } catch (error) {
        if (active) {
          clearInterval(timer);
          warn(reason(error));
        }
      } finally {
        reading = false;
      }
    }, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [jobId, jobStatus, workspace]);
  async function startExtraction(id: string) {
    if (!access.editTools) return;
    const result = await api<Job>(
      "/" + workspace + "/rate-cards/jobs/" + id + "/process",
      "POST",
      {},
    );
    applyJob({
      ...result,
      status: result.extractedVersion ? result.status : "queued",
    });
  }
  async function start(file: File | undefined) {
    if (!access.editTools || !file || busy || !workspace) return;
    warn("");
    tell("");
    approve(false);
    setProgress(0);
    if (!file.size || file.size > 10 * 1024 * 1024) {
      warn("Choose a non-empty file under 10 MB.");
      return;
    }
    const extension = file.name.toLowerCase().split(".").pop();
    const mime =
      extension === "csv"
        ? "text/csv"
        : extension === "pdf"
          ? "application/pdf"
          : extension === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "";
    if (!mime) {
      warn("Choose a CSV, XLSX or text PDF file.");
      return;
    }
    wait(true);
    try {
      const created = await api<{ jobId: string; uploadUrl: string }>(
        "/" + workspace + "/rate-cards/upload-url",
        "POST",
        {
          filename: file.name,
          mimeType: mime,
          sizeBytes: file.size,
          ...(replace ? { rateCardId: replace } : {}),
        },
      );
      history.replaceState(
        null,
        "",
        "/workspaces/resources?workspace=" +
          workspace +
          "&job=" +
          created.jobId,
      );
      setJob({
        id: created.jobId,
        status: "uploading",
        filename: file.name,
        errorMessage: null,
        extractedVersion: null,
      });
      edit([]);
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        upload.current = xhr;
        xhr.open(
          "PUT",
          created.uploadUrl.startsWith("https://")
            ? created.uploadUrl
            : "/api/workspaces/" +
                workspace +
                "/rate-cards/jobs/" +
                created.jobId +
                "/content",
        );
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.timeout = 25000;
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable)
            setProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(Error("The upload could not be saved. Retry the file."));
        xhr.onerror = () => reject(Error("The upload connection failed."));
        xhr.ontimeout = () => reject(Error("The upload timed out."));
        xhr.onabort = () => reject(Error("Upload cancelled."));
        xhr.send(file);
      });
      await startExtraction(created.jobId);
    } catch (error) {
      warn(
        error instanceof Error && !("status" in error)
          ? error.message
          : reason(error),
      );
    } finally {
      upload.current = null;
      wait(false);
    }
  }
  const canUpload =
    access.editTools &&
    !!workspace &&
    !busy &&
    !["queued", "processing"].includes(jobStatus ?? "");
  return (
    <main className="lib resources">
      <header className="rates-banner">
        <div>
          <small>
            <Layers3 size={15} aria-hidden /> Business resources
          </small>
          <h1>Prices and rate cards</h1>
          <p>
            Import a price list, review the rates and choose which tool to
            update.
          </p>
          <span>
            <ShieldCheck size={16} aria-hidden /> Live prices stay the same
            until you publish.
          </span>
        </div>
        <svg
          className="rates-art"
          aria-hidden="true"
          viewBox="0 0 400 200"
          fill="none"
        >
          <defs>
            <linearGradient id="sheet" x2="1" y2="1">
              <stop stopColor="#e9faff" />
              <stop offset="1" stopColor="#927fff" />
            </linearGradient>
            <pattern
              id="matrix"
              width="28"
              height="16"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 8 14 0 28 8 14 16Z"
                stroke="#d0cbff"
                strokeWidth=".5"
                opacity=".3"
              />
            </pattern>
          </defs>
          <rect width="400" height="200" fill="url(#matrix)" />
          {[68, 43, 18].map((y, i) => (
            <g key={y} transform={"translate(90 " + y + ")"}>
              <path
                d="M4 62Q-4 56 4 51L101 2Q110 -2 119 2L216 51Q224 56 216 62L119 111Q110 115 101 111Z"
                fill={i === 2 ? "url(#sheet)" : i ? "#7961fa" : "#4736bb"}
                stroke={i === 2 ? "white" : "#b6aaff"}
                strokeWidth="1.6"
              />
            </g>
          ))}
          <g transform="matrix(1 .51 -1 .51 195 36)" fill="#5141bb">
            <rect width="94" height="12" rx="4" />
            {[25, 45, 65].map((y) => (
              <g key={y}>
                <rect y={y} width="55" height="7" rx="3" opacity=".6" />
                <rect x="66" y={y} width="28" height="7" rx="3" />
              </g>
            ))}
          </g>
          <path
            d="M55 95V44h70m140 117h72V87"
            stroke="#b6b4ff"
            strokeDasharray="4 5"
          />
          <circle cx="55" cy="95" r="4" fill="#82f6df" />
          <circle cx="337" cy="87" r="4" fill="#acffef" />
        </svg>
      </header>
      {error && (
        <p role="alert">
          {error}{" "}
          {!workspace && (
            <Button onClick={() => retry((n) => n + 1)}>Retry</Button>
          )}
        </p>
      )}
      {!access.editTools && (
        <p>Your role has view-only access to business resources.</p>
      )}
      {message && <p role="status">{message}</p>}
      <div className="rate-layout">
        <section className="panel lib-card">
          <h2>
            <FileSpreadsheet aria-hidden /> Import a rate card
          </h2>
          <p>Include an item, unit and price on each row.</p>
          {replace && (
            <p>
              Adding a version to{" "}
              {cards.find((card) => card.id === replace)?.name}.{" "}
              <Button onClick={() => setReplace("")}>
                Start a new card instead
              </Button>
            </p>
          )}
          <label
            className="rate-picker"
            data-dragging={dragging}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = canUpload ? "copy" : "none";
              drag(canUpload);
            }}
            onDragLeave={(e) => {
              if (!(
                e.relatedTarget instanceof Node &&
                e.currentTarget.contains(e.relatedTarget)
              ))
                drag(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              drag(false);
              if (!canUpload) return;
              if (e.dataTransfer.files.length !== 1) {
                warn("Drop one price list at a time.");
                return;
              }
              void start(e.dataTransfer.files[0]);
            }}
          >
            <UploadCloud size={28} aria-hidden />
            <strong>
              {dragging
                ? "Release to import"
                : busy
                  ? "Working on your file…"
                  : "Drop a price list here"}
            </strong>
            <span>CSV, XLSX or text-based PDF · Up to 10 MB</span>
            <b>Choose file</b>
            <input
              ref={fileInput}
              aria-label="Choose rate card"
              type="file"
              accept=".csv,.pdf,.xlsx"
              disabled={!canUpload}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void start(file);
              }}
            />
          </label>
          <div className="rate-help">
            <span>Up to 500 rates per file</span>
            <a href="/sample-rates.csv" download>
              <Download size={15} aria-hidden /> Download sample CSV
            </a>
          </div>
          {busy && (
            <>
              <progress
                max={100}
                value={progress}
                aria-label="File upload progress"
              />
              <span>{progress}% uploaded</span>
            </>
          )}
          {job && (
            <>
              <h3>{job.filename}</h3>
              <p role="status">
                {job.status === "queued"
                  ? "Waiting to extract"
                  : job.status === "processing"
                    ? "Extracting rates"
                    : job.status.replaceAll("_", " ")}
              </p>
              {job.errorMessage && <p>{job.errorMessage}</p>}
              {["failed", "pending_upload"].includes(job.status) && (
                <Button
                  disabled={!access.editTools || busy}
                  onClick={() =>
                    startExtraction(job.id).catch((error) =>
                      warn(reason(error)),
                    )
                  }
                >
                  Retry extraction
                </Button>
              )}
              {!job.extractedVersion && job.status !== "cancelled" && (
                <Button
                  disabled={!access.editTools}
                  onClick={async () => {
                    if (!access.editTools) return;
                    upload.current?.abort();
                    try {
                      applyJob(
                        await api<Job>(
                          "/" +
                            workspace +
                            "/rate-cards/jobs/" +
                            job.id +
                            "/cancel",
                          "POST",
                          {},
                        ),
                      );
                    } catch (error) {
                      warn(reason(error));
                    }
                  }}
                >
                  Cancel import
                </Button>
              )}
            </>
          )}
        </section>
        <section className="panel lib-card">
          <h2>
            <FolderOpen aria-hidden /> Rate-card library{" "}
            {workspace && <small>{cards.length}</small>}
          </h2>
          {!workspace && !error && <p role="status">Loading rate cards…</p>}
          {workspace && !cards.length && (
            <div className="rate-empty">
              <strong>No rate cards yet</strong>
              <p>
                Confirmed prices appear here. You can compare versions whenever
                your rates change.
              </p>
              <div className="rate-sample">
                <span>
                  <FileSpreadsheet size={16} aria-hidden />
                  Sample price list
                </span>
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Unit</th>
                      <th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Flyer</td>
                      <td>Copy</td>
                      <td>0.20</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {cards.map((card) => (
            <article key={card.id}>
              <h3>{card.name}</h3>
              <p>
                {card.currentVersion
                  ? "Confirmed version " + card.currentVersion
                  : "Awaiting review"}
              </p>
              <Button
                disabled={!access.editTools || busy}
                onClick={() => {
                  setReplace(card.id);
                  fileInput.current?.focus();
                  tell("Choose a file to add a reviewed version.");
                }}
              >
                Add version to {card.name}
              </Button>
              {card.currentVersion > 1 && (
                <Button
                  onClick={async () => {
                    try {
                      const result = await api<{
                        added: unknown[];
                        removed: unknown[];
                        changed: unknown[];
                      }>(
                        "/" +
                          workspace +
                          "/rate-cards/" +
                          card.id +
                          "/diff?fromVersion=" +
                          (card.currentVersion - 1) +
                          "&toVersion=" +
                          card.currentVersion,
                      );
                      showDiff(
                        result.added.length +
                          " added - " +
                          result.removed.length +
                          " removed - " +
                          result.changed.length +
                          " rates changed. Live prices are unchanged.",
                      );
                    } catch (error) {
                      warn(reason(error));
                    }
                  }}
                >
                  Compare latest rates
                </Button>
              )}
            </article>
          ))}
          {diff && <p role="status">{diff}</p>}
        </section>
      </div>
      {job?.extractedVersion && (
        <fieldset
          disabled={!access.editTools || busy || job.status === "confirmed"}
          className="panel lib-card"
        >
          <legend className="sr-only">Review extracted rates</legend>
          <h2>Review extracted rates</h2>
          <p>
            Check every label, unit and amount before confirming version{" "}
            {job.extractedVersion.versionNumber}.
          </p>
          {job.extractedVersion.confidenceFlags.map((flag) => (
            <p key={flag.itemId}>
              {flag.itemId} - {flag.reason}
            </p>
          ))}
          <div className="resource-table" style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Unit</th>
                  <th>Rate</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        aria-label={"Item " + (index + 1)}
                        value={row.label}
                        maxLength={160}
                        onChange={(e) => {
                          approve(false);
                          edit(
                            rows.map((value, i) =>
                              i === index
                                ? { ...value, label: e.target.value }
                                : value,
                            ),
                          );
                        }}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={"Unit " + (index + 1)}
                        value={row.unit}
                        maxLength={32}
                        onChange={(e) => {
                          approve(false);
                          edit(
                            rows.map((value, i) =>
                              i === index
                                ? { ...value, unit: e.target.value }
                                : value,
                            ),
                          );
                        }}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={"Rate " + (index + 1)}
                        type="number"
                        min={0}
                        step="any"
                        value={row.rate}
                        onChange={(e) => {
                          approve(false);
                          edit(
                            rows.map((value, i) =>
                              i === index
                                ? { ...value, rate: Number(e.target.value) }
                                : value,
                            ),
                          );
                        }}
                      />
                    </td>
                    <td>
                      {row.confidence}
                      <Button
                        onClick={() => {
                          approve(false);
                          edit(rows.filter((_, i) => i !== index));
                        }}
                      >
                        Remove rate {index + 1}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="panel lib-card">
            <h3>Apply to a tool draft (optional)</h3>
            <p>
              Choose one row for a price per unit. For menus, match every row to
              a different option by name, such as Gold or Premium decor. Enter
              hall hire separately in the builder. Check units and currency
              first. Rates are copied once without conversion. The live version
              stays unchanged until approval and publication.
            </p>
            <Button
              variant="outline"
              disabled={busy || loadingTools}
              onClick={() => void loadTools()}
            >
              Load available tools
            </Button>
            {toolError && <p role="alert">{toolError}</p>}
            <Dropdown
              label="Tool to update"
              value={selectedTool}
              disabled={busy || loadingTools}
              options={[
                {
                  value: "",
                  label: "Library only — keep tool prices unchanged",
                },
                ...tools
                  .filter((tool) => tool.status !== "archived")
                  .map((tool) => ({
                    value: tool.id,
                    label: tool.name + " · Revision " + tool.revision,
                  })),
              ]}
              onChange={(value) => {
                selectTool(value);
                approve(false);
              }}
            />
            {toolCursor && (
              <Button
                variant="quiet"
                disabled={busy || loadingTools}
                onClick={() => void loadTools(toolCursor)}
              >
                Load more tools
              </Button>
            )}
            {targetTool && (
              <p>
                These reviewed rates will update the private draft of “
                {targetTool.name}”. Its published version will remain unchanged.
              </p>
            )}
          </div>
          <label>
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
            />
            I reviewed every item, unit and rate.
          </label>
          <Button
            disabled={
              busy ||
              !approved ||
              !rows.length ||
              rows.some(
                (row) =>
                  !row.label.trim() ||
                  !row.unit.trim() ||
                  !Number.isFinite(row.rate) ||
                  row.rate < 0,
              )
            }
            onClick={async () => {
              wait(true);
              warn("");
              try {
                await api(
                  "/" + workspace + "/rate-cards/jobs/" + job.id + "/confirm",
                  "POST",
                  {
                    rates: rows.map((row) => ({ ...row, confidence: "high" })),
                    ...(targetTool
                      ? {
                          widgetId: targetTool.id,
                          widgetRevision: targetTool.revision,
                        }
                      : {}),
                  },
                );
                tell(
                  targetTool
                    ? "Rates applied to a new saved draft version. Review and approve it before publishing. Live prices are unchanged."
                    : "Rates confirmed. Published tools have not changed.",
                );
                approve(false);
                selectTool("");
                applyJob(
                  await api<Job>(`/${workspace}/rate-cards/jobs/${job.id}`),
                );
                if (targetTool) await loadTools();
                await library();
              } catch (error) {
                warn(reason(error));
              } finally {
                wait(false);
              }
            }}
          >
            Confirm reviewed rates
          </Button>
        </fieldset>
      )}
      {workspace && access.editTools && (
        <ConnectedAssistant workspace={workspace} />
      )}
    </main>
  );
}
