"use client";
import { releaseHold } from "../../../../api/src/common/release-check";
import { useWorkspaceRefresh } from "../workspaces/refresh";
import { useNotice } from "../feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WorkspaceAccess, type Access } from "../workspaces/access";
import { Button, Loader, FetchError, Overlay } from "../controls";
import { Dropdown } from "../dropdown";
import {
  CheckCircle2,
  Globe2,
  LockKeyhole,
  FileCheck2,
  Link2,
  Pencil,
} from "lucide-react";
import { api, isId, reason, Failure } from "../onboarding/store";
import { SharePanel, ShareField, type Distribution } from "./share-panel";
type Capacity = { used: number; limit: number | null };
type Usage = { published?: Capacity; brandingRemoval?: boolean };
async function readUsage(
  workspace: string,
  owner: boolean,
  signal: AbortSignal,
) {
  const usage = await api<Usage>(
    "/" + workspace + "/usage",
    "GET",
    undefined,
    undefined,
    signal,
  );
  if (!usage.published && owner) {
    // Older APIs only expose the published count in the owner billing summary.
    const billing = await api<{ usage: (Capacity & { label: string })[] }>(
      "/" + workspace + "/billing",
      "GET",
      undefined,
      undefined,
      signal,
    );
    usage.published = billing.usage.find(
      (item) => item.label === "Published tools",
    );
  }
  return usage;
}
type Version = {
  id: string;
  versionNumber: number;
  status: string;
  checksum: string;
  config: Record<string, unknown>;
};
type Detail = {
  id: string;
  name: string;
  slug: string;
  status: string;
  revision: number;
  distribution?: Distribution | null;
  allowedEmbedOrigins?: string[];
  templateId?: string;
  config?: Record<string, unknown>;
  publishedVersionId: string | null;
  versions: Version[];
};
// Older deployments return distribution only on publish. A live slug is stable.
function publishedVersion(tool: Detail) {
  return tool.versions.find((v) =>
    tool.publishedVersionId
      ? v.id === tool.publishedVersionId
      : v.status === "published",
  );
}
function liveLinks(tool: Detail): Distribution | undefined {
  if (tool.status !== "published") return;
  if (tool.distribution) return tool.distribution;
  if (!/^[-a-z0-9]{1,120}$/.test(tool.slug)) return;
  const live = publishedVersion(tool);
  const origin = window.location.origin;
  const publicUrl = origin + "/w/" + tool.slug;
  return {
    publicUrl,
    versionNumber: live?.versionNumber ?? 0,
    allowedEmbedOrigins: tool.allowedEmbedOrigins ?? [],
    qrDestinationUrl:
      publicUrl + "?src=qr" + (live ? "&v=" + live.versionNumber : ""),
    embedScript:
      '<script src="' +
      origin +
      '/widget.js" data-slug="' +
      tool.slug +
      '" data-widget-origin="' +
      origin +
      '" defer></script>',
    iframeCode:
      '<iframe src="' +
      publicUrl +
      '?embed=1" title="Interactive estimate" width="100%" height="720" style="border:0" loading="lazy"></iframe>',
  };
}
export function ConnectedPublishing() {
  return (
    <WorkspaceAccess>
      {(access) => <Publishing access={access} />}
    </WorkspaceAccess>
  );
}
function Publishing({ access }: { access: Access }) {
  const [usage, setUsage] = useState<Usage>();
  const [quotaError, setQuotaError] = useState("");
  const [denied, setDenied] = useState<"capacity" | "branding" | "plan">();
  const usageRequest = useRef<AbortController | null>(null);
  const refreshUsage = useCallback(
    (workspace: string) => {
      if (!access.publishTools) return;
      usageRequest.current?.abort();
      const request = new AbortController();
      usageRequest.current = request;
      setQuotaError("");
      setUsage(undefined);
      void readUsage(workspace, access.manageBilling, request.signal)
        .then((value) => {
          if (request.signal.aborted) return;
          setUsage(value);
          if (value.published) setDenied(undefined);
          else setQuotaError("Publishing limits are unavailable.");
        })
        .catch(() => {
          if (!request.signal.aborted)
            setQuotaError("Could not check publishing limits.");
        });
    },
    [access.publishTools, access.manageBilling],
  );
  const [reviewId, setReviewId] = useState("");
  const [attempt, retry] = useState(0);
  const [path, setPath] = useState(""),
    [detail, setDetail] = useState<Detail>(),
    [version, setVersion] = useState(""),
    [origins, setOrigins] = useState(""),
    [checked, check] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [message, tell] = useState(""),
    [delivery, setDelivery] = useState<Distribution>(),
    [reviewVersion, setReviewVersion] = useState(""),
    [review, setReview] = useState("");
  useNotice(message);
  useWorkspaceRefresh(() => {
    if (busy) return;
    if (!path) {
      retry((n) => n + 1);
      return;
    }
    warn("");
    refreshUsage(path.split("/")[1] ?? "");
    void load()
      .then(() => tell("Publishing status refreshed."))
      .catch((e) => warn(reason(e)));
  });
  const dialog = useRef<HTMLDialogElement>(null),
    controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    const params = new URLSearchParams(location.search),
      workspace = params.get("workspace") || "",
      tool = params.get("tool") || params.get("id") || "";
    const target = "/" + workspace + "/widgets/" + tool;
    Promise.resolve()
      .then(() => {
        if (!isId(workspace) || !isId(tool))
          throw Error("Choose a saved tool from your workspace.");
        refreshUsage(workspace);
        return api<Detail>(
          target,
          undefined,
          undefined,
          undefined,
          request.signal,
        );
      })
      .then((value) => {
        setPath(target);
        const links = liveLinks(value);
        setDelivery(links);
        setOrigins(
          (value.allowedEmbedOrigins ?? links?.allowedEmbedOrigins ?? []).join(
            "\n",
          ),
        );
        setDetail(value);
        const review = params.get("review");
        if (review) {
          const requested = value.versions.find((item) => item.id === review);
          check(false);
          setVersion(requested ? String(requested.versionNumber) : "");
          if (!requested)
            warn(
              "That version is unavailable. Choose a saved version to review.",
            );
          return;
        }
        setVersion(
          String(
            publishedVersion(value)?.versionNumber ??
              value.versions[0]?.versionNumber ??
              "",
          ),
        );
      })
      .catch((e) => {
        if (!request.signal.aborted) warn(reason(e));
      });
    return () => {
      request.abort();
      usageRequest.current?.abort();
    };
  }, [attempt, refreshUsage]);
  async function load() {
    const value = await api<Detail>(path);
    setDetail(value);
    setDelivery((previous) =>
      value.status === "published"
        ? (value.distribution ?? previous ?? liveLinks(value))
        : undefined,
    );
    return value;
  }
  const selected = detail?.versions.find(
    (v) => String(v.versionNumber) === version,
  );
  const rates = selected?.config.pricing;
  const price =
    rates &&
    typeof rates === "object" &&
    "mode" in rates &&
    rates.mode === "per_unit" &&
    "unitRate" in rates &&
    "baseFee" in rates
      ? rates
      : null;
  const questions = selected?.config.fields;
  const different =
    selected &&
    detail?.config &&
    JSON.stringify(selected.config) !== JSON.stringify(detail.config);
  const capture = selected?.config.leadCapture;
  const needsWhatsAppNumber =
    !!capture &&
    typeof capture === "object" &&
    "channel" in capture &&
    ["both", "whatsapp"].includes(String(capture.channel)) &&
    !("enabled" in capture && capture.enabled === false) &&
    (!("whatsappNumber" in capture) ||
      !/^\d{6,15}$/.test(
        String(capture.whatsappNumber).replace(/[^0-9]/g, ""),
      ));
  const allowed = origins
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const validOrigins =
    allowed.length <= 20 &&
    allowed.every((raw) => {
      try {
        const url = new URL(raw);
        return (
          url.origin === raw &&
          (url.protocol === "https:" ||
            (url.protocol === "http:" &&
              ["localhost", "127.0.0.1"].includes(url.hostname)))
        );
      } catch {
        return false;
      }
    });
  const live = detail?.status === "published";
  const approved =
    selected && ["approved", "published"].includes(selected.status);
  const branding = selected?.config.branding;
  const hidesBrand =
    !!branding &&
    typeof branding === "object" &&
    "showPoweredBy" in branding &&
    branding.showPoweredBy === false;
  const brandBlocked =
    hidesBrand && (usage?.brandingRemoval === false || denied === "branding");
  const capacity = usage?.published;
  const full =
    !live &&
    (denied === "capacity" ||
      !!(
        capacity &&
        capacity.limit !== null &&
        capacity.used >= capacity.limit
      ));
  const checking = !live && !capacity && access.publishTools;
  const savedOrigins =
    detail?.allowedEmbedOrigins ?? delivery?.allowedEmbedOrigins ?? [];
  const unchanged =
    live &&
    !!selected &&
    (detail?.publishedVersionId
      ? selected.id === detail.publishedVersionId
      : selected.status === "published") &&
    allowed.length === savedOrigins.length &&
    allowed.every((origin, index) => origin === savedOrigins[index]);
  const hold =
    selected && selected.id !== detail?.publishedVersionId
      ? releaseHold(detail?.templateId, selected.config)
      : "";
  const block = hold
    ? hold
    : !access.publishTools
      ? "An owner or admin can publish this tool."
      : detail?.status === "archived"
        ? "Restore this tool before publishing."
        : brandBlocked
          ? "Enable Powered by BuildKit and save a new version, or upgrade to Business or above."
          : full
            ? "Publish limit reached. Unpublish another tool or upgrade your plan."
            : denied === "plan"
              ? "Your plan does not allow this change. Review your plan limits."
              : checking
                ? quotaError || "Checking publishing limits…"
                : needsWhatsAppNumber
                  ? "Fix the contact channel before publishing."
                  : !validOrigins
                    ? "Check your embed origins."
                    : !approved
                      ? "Approve this version before publishing."
                      : unchanged
                        ? "This version is already live. Change embed origins or select a different version to update it."
                        : "";
  async function act(
    kind:
      "approve" | "publish" | "unpublish" | "rollback" | "preview" | "revoke",
  ) {
    if (!detail || busy) return;
    if (kind === "publish" && block) return;
    if (
      kind === "rollback" &&
      (hold || brandBlocked || full || denied === "plan")
    )
      return;
    if (
      ["preview", "revoke"].includes(kind)
        ? !access.editTools
        : !access.publishTools
    )
      return;
    wait(true);
    warn("");
    tell("");
    try {
      if (kind === "unpublish") {
        await api(path + "/unpublish", "POST", {}, detail.revision);
        setDelivery(undefined);
        tell("Public access stopped. Drafts and versions are preserved.");
        dialog.current?.close();
      } else if (!selected) return;
      else if (kind === "revoke") {
        if (!reviewId) return;
        await api(
          "/" + path.split("/")[1] + "/preview-links/" + reviewId,
          "DELETE",
          {},
        );
        setReview("");
        setReviewId("");
        tell("Private review access revoked.");
      } else if (kind === "approve") {
        await api(
          path + "/versions/" + selected.id + "/approve",
          "POST",
          {},
          detail.revision,
        );
        tell("This version is approved by your signed-in account.");
        check(false);
      } else if (kind === "preview") {
        const result = await api<{ id: string; previewUrl: string }>(
          path + "/preview-links",
          "POST",
          { versionId: selected.id, expiresInHours: 24 },
          detail.revision,
        );
        setReview(result.previewUrl);
        setReviewVersion(version);
        setReviewId(result.id);
        tell("Private review link created. It expires in 24 hours.");
      } else {
        const result = await api<Distribution>(
          path + (kind === "rollback" ? "/rollback" : "/publish"),
          "POST",
          kind === "rollback"
            ? { targetVersionId: selected.id }
            : {
                versionId: selected.id,
                ...(detail.allowedEmbedOrigins !== undefined ||
                allowed.length ||
                detail.status !== "published"
                  ? { allowedEmbedOrigins: allowed }
                  : {}),
              },
          detail.revision,
        );
        setDelivery(result);
        setOrigins(result.allowedEmbedOrigins.join("\n"));
        tell(
          kind === "rollback"
            ? "The selected approved version is live."
            : "Your approved version is live.",
        );
        check(false);
      }
      if (["publish", "unpublish", "rollback"].includes(kind))
        refreshUsage(path.split("/")[1] ?? "");
      await load();
      if (kind === "publish" || kind === "rollback") {
        requestAnimationFrame(() =>
          document.getElementById("live-sharing")?.focus(),
        );
      }
    } catch (e) {
      if (
        e instanceof Failure &&
        e.status === 402 &&
        (kind === "publish" || kind === "rollback")
      ) {
        setDenied(
          e.code === "BRANDING_REQUIRED" ||
            (hidesBrand && usage?.brandingRemoval === false)
            ? "branding"
            : live
              ? "plan"
              : "capacity",
        );
        return;
      }
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  if (!detail)
    return (
      <main className="lib">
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
        <Link href="/workspaces">Open workspaces</Link>
      </main>
    );
  return (
    <main className="lib release-page">
      <div className="release-head">
        <div>
          <small>Publishing</small>
          <h1>{detail.name}</h1>
          <p>
            {live
              ? "Your public tool stays live while you edit the draft."
              : "Review a saved version before sharing it with customers."}
          </p>
        </div>
        <div className="release-actions">
          <span className="release-state" data-live={live}>
            {live ? "Live" : detail.status}
          </span>
          <Link
            className="release-edit"
            href={
              "/workspaces/builder?workspace=" +
              path.split("/")[1] +
              "&tool=" +
              detail.id
            }
          >
            <Pencil size={15} />
            {live
              ? access.editTools
                ? "Edit tool"
                : "View tool"
              : access.editTools
                ? "Edit draft"
                : "View draft"}
          </Link>
          {live && access.publishTools && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => dialog.current?.showModal()}
            >
              Unpublish tool
            </Button>
          )}
        </div>
      </div>
      {!access.publishTools && (
        <p>
          {access.editTools
            ? "You can prepare drafts and private review links. An owner or admin must approve and publish."
            : "Your role has view-only access. An owner or admin must approve and publish."}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {access.publishTools &&
        (full ||
          brandBlocked ||
          denied === "plan" ||
          (!live && quotaError)) && (
          <div role="alert" className="release-limit">
            <LockKeyhole size={19} />
            <div>
              <strong>
                {brandBlocked
                  ? "Branding required"
                  : full
                    ? "Publish limit reached"
                    : denied === "plan"
                      ? "Plan restriction"
                      : "Check publishing limits"}
              </strong>
              <p>
                {full && !brandBlocked
                  ? "Unpublish another tool to free a slot, or choose a higher plan. You can still create a private review link."
                  : block}
              </p>
              {!access.manageBilling && (
                <p>Contact the workspace owner to change plans.</p>
              )}
            </div>
            {access.manageBilling && (
              <Link
                href={"/billing?workspace=" + path.split("/")[1] + "&tab=Plans"}
              >
                Compare plans
              </Link>
            )}
            <button
              disabled={busy}
              onClick={() => refreshUsage(path.split("/")[1] ?? "")}
            >
              Check again
            </button>
          </div>
        )}
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              void load()
                .then((latest) => {
                  setOrigins(latest.allowedEmbedOrigins?.join("\n") ?? "");
                  setVersion(String(latest.versions[0]?.versionNumber ?? ""));
                  check(false);
                  warn("");
                })
                .catch((e) => warn(reason(e)));
            }}
          >
            Reload latest version
          </button>
        </p>
      )}
      {live && delivery && (
        <SharePanel
          key={delivery.publicUrl}
          delivery={delivery}
          canPublish={access.publishTools}
        />
      )}
      <div className="release-grid">
        <section className="panel lib-card">
          <h2>
            <FileCheck2 />
            Review version
          </h2>
          <Dropdown
            disabled={busy}
            label="Version to review"
            value={version}
            options={detail.versions.map((v) => String(v.versionNumber))}
            onChange={(value) => {
              setVersion(value);
              if (denied !== "capacity") setDenied(undefined);
              check(false);
              tell("");
            }}
          />
          {selected && (
            <div className="review-summary">
              <strong>
                {selected.id === detail.publishedVersionId
                  ? "Live now"
                  : "Selected for review"}{" "}
                · Version {version}
              </strong>
              {different && (
                <p role="status">
                  Your saved draft differs from this version. Only the selected
                  version will go live.
                </p>
              )}
              {Array.isArray(questions) && (
                <p>
                  Customers answer {questions.map((q) => q.label).join(", ")}
                </p>
              )}
              {price && (
                <p>
                  Price per unit · {String(selected.config.currency)}{" "}
                  {String(price.unitRate)}
                  <br />
                  One-time fee · {String(selected.config.currency)}{" "}
                  {String(price.baseFee)}
                </p>
              )}
            </div>
          )}
          {approved ? (
            <p className="release-approved">
              <CheckCircle2 size={17} />
              Version {version} approved
            </p>
          ) : (
            <p>
              {selected
                ? "Check your inputs and prices before approving."
                : "Save a version in the builder to get started."}
            </p>
          )}
          <details>
            <summary>Advanced configuration</summary>
            <pre
              style={{
                maxHeight: 360,
                overflow: "auto",
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {JSON.stringify(selected?.config, null, 2)}
            </pre>
          </details>
          {hold && <p role="status">{hold}</p>}
          {!hold && !approved && selected && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => check(event.target.checked)}
                  disabled={!access.publishTools || busy}
                />
                I checked the questions, rates and results for version {version}
                . These are my business prices.
              </label>
              <div className="lib-actions">
                <Button
                  disabled={
                    !access.publishTools ||
                    !checked ||
                    busy ||
                    !selected ||
                    selected.status === "published" ||
                    selected.status === "approved"
                  }
                  onClick={() => act("approve")}
                >
                  {selected &&
                  ["approved", "published"].includes(selected.status)
                    ? "Approved"
                    : "Approve this version"}
                </Button>
              </div>
            </>
          )}
          <section className="share-box">
            <h3>
              <Link2 size={17} />
              Private review
            </h3>
            <p>
              Anyone with this link can test the saved version for 24 hours.
              Copy it before leaving this page.
            </p>
            {reviewId ? (
              <>
                <ShareField
                  key={reviewId}
                  label={"Review link · Version " + reviewVersion}
                  value={review}
                />
                <div className="lib-actions">
                  <a href={review} target="_blank" rel="noreferrer">
                    Open review ↗
                  </a>
                  <Button
                    variant="outline"
                    disabled={!access.editTools || busy}
                    onClick={() => act("revoke")}
                  >
                    Revoke review link
                  </Button>
                </div>
              </>
            ) : (
              <Button
                variant="outline"
                disabled={!access.editTools || busy || !selected}
                onClick={() => act("preview")}
              >
                Create private review link
              </Button>
            )}
          </section>
        </section>
        <section className="panel lib-card">
          <h2>
            <Globe2 />
            Publish &amp; share
          </h2>
          {needsWhatsAppNumber && (
            <p role="alert">
              Add a WhatsApp number with country code under Appearance → Lead
              capture, or choose inbox. Save a new version before publishing.
            </p>
          )}
          {capacity && (
            <div className="release-quota">
              <strong>Published tools</strong>
              <span>
                {capacity.used} / {capacity.limit ?? "Unlimited"}
              </span>
              {capacity.limit !== null && (
                <progress
                  aria-label="Published tools"
                  value={Math.min(capacity.used, capacity.limit)}
                  max={capacity.limit || 1}
                />
              )}
              {live && (
                <small>Updating this live tool uses no extra slot.</small>
              )}
            </div>
          )}
          <label>
            Websites allowed to embed this tool
            <textarea
              id="embed-sites"
              aria-label="Allowed embed origins"
              disabled={!access.publishTools || busy}
              value={origins}
              onChange={(event) => setOrigins(event.target.value)}
              placeholder="https://your-business.com"
              maxLength={4000}
              rows={3}
              style={{ width: "100%" }}
            />
          </label>
          <small>
            Use one address per line, such as https://www.example.com. Leave
            blank for link sharing only. If the embed does not appear, check the
            exact website address including www. You can still share the public
            link.
          </small>
          {!validOrigins && (
            <p role="alert">
              Enter up to 20 HTTPS website addresses. Remove any page path or
              trailing slash.
            </p>
          )}
          <div className="lib-actions">
            <span
              className="publish-trigger"
              tabIndex={block ? 0 : undefined}
              aria-describedby={block ? "publish-help" : undefined}
            >
              <Button disabled={busy || !!block} onClick={() => act("publish")}>
                {unchanged
                  ? "Already live"
                  : live
                    ? "Update live tool"
                    : "Publish approved version"}
              </Button>
              {block && (
                <span id="publish-help" role="tooltip">
                  {block}
                </span>
              )}
            </span>
          </div>
          {selected &&
            detail.publishedVersionId &&
            selected.id !== detail.publishedVersionId && (
              <Button
                variant="outline"
                disabled={
                  !access.publishTools ||
                  busy ||
                  brandBlocked ||
                  full ||
                  denied === "plan" ||
                  !!hold ||
                  !["approved", "published"].includes(selected.status)
                }
                onClick={() => act("rollback")}
              >
                Restore this approved version
              </Button>
            )}
        </section>
      </div>
      <Overlay panel={dialog} title="Stop public access">
        <h2>Unpublish this tool?</h2>
        <p>
          Customers cannot open or submit this estimate after confirmation.
          Saved drafts and versions remain available.
        </p>
        <div className="lib-actions">
          <Button
            disabled={!access.publishTools || busy}
            onClick={() => dialog.current?.close()}
          >
            Keep published
          </Button>
          <Button
            disabled={!access.publishTools || busy}
            onClick={() => act("unpublish")}
          >
            Confirm unpublish
          </Button>
        </div>
      </Overlay>
    </main>
  );
}
