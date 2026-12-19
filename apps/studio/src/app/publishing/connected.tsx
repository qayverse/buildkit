"use client";
import { useNotice } from "../feedback";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { WorkspaceAccess, type Access } from "../workspaces/access";
import { Brand } from "../shared";
import { Button, Skeleton, Overlay } from "../controls";
import { Dropdown } from "../dropdown";
import { api, isId, reason } from "../onboarding/store";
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
  publishedVersionId: string | null;
  versions: Version[];
};
type Distribution = {
  publicUrl: string;
  embedScript: string;
  iframeCode: string;
  qrDestinationUrl: string;
};
export function ConnectedPublishing() {
  return (
    <WorkspaceAccess>
      {(access) => <Publishing access={access} />}
    </WorkspaceAccess>
  );
}
function Publishing({ access }: { access: Access }) {
  const [reviewId, setReviewId] = useState("");
  const [path, setPath] = useState(""),
    [detail, setDetail] = useState<Detail>(),
    [version, setVersion] = useState(""),
    [origins, setOrigins] = useState(""),
    [checked, check] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [message, tell] = useState(""),
    [delivery, setDelivery] = useState<Distribution>(),
    [review, setReview] = useState("");
  useNotice(message);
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
        setDetail(value);
        setVersion(String(value.versions[0]?.versionNumber ?? ""));
      })
      .catch((e) => {
        if (!request.signal.aborted) warn(reason(e));
      });
    return () => request.abort();
  }, []);
  async function load() {
    const value = await api<Detail>(path);
    setDetail(value);
    return value;
  }
  const selected = detail?.versions.find(
    (v) => String(v.versionNumber) === version,
  );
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
  async function act(
    kind:
      "approve" | "publish" | "unpublish" | "rollback" | "preview" | "revoke",
  ) {
    if (!selected || !detail || busy) return;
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
      if (kind === "revoke") {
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
        setReviewId(result.id);
        tell("Private review link created. It expires in 24 hours.");
      } else if (kind === "unpublish") {
        await api(path + "/unpublish", "POST", {}, detail.revision);
        setDelivery(undefined);
        tell("Public access stopped. Drafts and versions are preserved.");
        dialog.current?.close();
      } else {
        const result = await api<Distribution>(
          path + (kind === "rollback" ? "/rollback" : "/publish"),
          "POST",
          kind === "rollback"
            ? { targetVersionId: selected.id }
            : { versionId: selected.id, allowedEmbedOrigins: allowed },
          detail.revision,
        );
        setDelivery(result);
        tell(
          kind === "rollback"
            ? "The selected approved version is live."
            : "Your approved version is live.",
        );
        check(false);
      }
      await load();
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  if (!detail)
    return (
      <main className="lib">
        {error ? <p role="alert">{error}</p> : <Skeleton />}
        <Link href="/workspaces">Open workspaces</Link>
      </main>
    );
  return (
    <main className="lib">
      <nav>
        <Link href={"/workspaces/tools?workspace=" + path.split("/")[1]}>
          Saved tools
        </Link>
        <Link
          href={
            "/workspaces/builder?workspace=" +
            path.split("/")[1] +
            "&tool=" +
            detail.id
          }
        >
          {access.editTools ? "Edit draft" : "View draft"}
        </Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Review, approve &amp; share</small>
          <h1>{detail.name}</h1>
          <p>
            Publish with confidence. Customer estimates use the exact approved
            version.
          </p>
        </div>
        <span className="badge">{detail.status}</span>
      </div>
      {!access.publishTools && (
        <p>
          {access.editTools
            ? "You can prepare drafts and private review links. An owner or admin must approve and publish."
            : "Your role has view-only access. An owner or admin must approve and publish."}
        </p>
      )}
      <p role="status">{message}</p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              void load()
                .then(() => warn(""))
                .catch((e) => warn(reason(e)));
            }}
          >
            Reload latest version
          </button>
        </p>
      )}
      <div className="lib-steps">
        <section className="panel lib-card">
          <h2>1. Review the version</h2>
          <Dropdown
            label="Version to review"
            value={version}
            options={detail.versions.map((v) => String(v.versionNumber))}
            onChange={(value) => {
              setVersion(value);
              check(false);
              setReview("");
            }}
          />
          <p>
            Version {selected?.versionNumber} · {selected?.status}
          </p>
          <p>
            Review this version snapshot before approving. To include newer
            draft edits, save a version in the builder first.
          </p>
          <details>
            <summary>Review configuration</summary>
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
          <label className="check">
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => check(event.target.checked)}
              disabled={!access.publishTools || busy}
            />
            I have reviewed the inputs, prices and expected results
          </label>
          <div className="lib-actions">
            <Button
              disabled={!access.publishTools || !checked || busy || !selected}
              onClick={() => act("approve")}
            >
              Approve this version
            </Button>
          </div>
        </section>
        <section className="panel lib-card">
          <h2>2. Publish &amp; distribute</h2><ul className="bk-readiness"><li>{selected && ["approved","published"].includes(selected.status) ? "✓ Version approved" : "○ Approve a version first"}</li><li>{validOrigins ? "✓ Embed origins valid" : "○ Fix embed origins"}</li><li>{detail.status === "published" ? "✓ Live now" : "○ Not published yet"}</li></ul>
          <p>
            Share the approved version. Editing a draft never changes a live
            estimate.
          </p>
          <label>
            Allowed embed origins
            <textarea
              disabled={!access.publishTools}
              value={origins}
              onChange={(event) => setOrigins(event.target.value)}
              placeholder="https://your-business.com"
              maxLength={4000}
              rows={3}
              style={{ width: "100%" }}
            />
          </label>
          <small>
            One exact HTTPS origin per line. Leave empty to disable embedding.
          </small>
          {!validOrigins && (
            <p role="alert">
              Use up to 20 exact origins without a trailing slash or path.
            </p>
          )}
          <div className="lib-actions">
            <Button
              variant={
                selected && ["approved", "published"].includes(selected.status)
                  ? "solid"
                  : "outline"
              }
              disabled={
                !access.publishTools ||
                busy ||
                !validOrigins ||
                !selected ||
                !["approved", "published"].includes(selected.status)
              }
              onClick={() => act("publish")}
            >
              Publish approved version
            </Button>
            {detail.status === "published" && (
              <Button
                variant="outline"
                disabled={!access.publishTools || busy}
                onClick={() => dialog.current?.showModal()}
              >
                Unpublish tool
              </Button>
            )}
          </div>
          {selected &&
            detail.publishedVersionId &&
            selected.id !== detail.publishedVersionId && (
              <Button
                variant="outline"
                disabled={
                  !access.publishTools ||
                  busy ||
                  !["approved", "published"].includes(selected.status)
                }
                onClick={() => act("rollback")}
              >
                Restore this approved version
              </Button>
            )}
          {delivery && (
            <section>
              <h3>Your live links</h3>
              <Link
                href={delivery.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open published estimate
              </Link>
              <label>
                Share link
                <input
                  readOnly
                  value={delivery.publicUrl}
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <label>
                Embed script
                <textarea
                  readOnly
                  value={delivery.embedScript}
                  rows={4}
                  style={{ width: "100%" }}
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <label>
                Iframe code
                <textarea
                  readOnly
                  value={delivery.iframeCode}
                  rows={4}
                  style={{ width: "100%" }}
                  onFocus={(event) => event.target.select()}
                />
              </label>
              <p>
                QR destination:{" "}
                <a href={delivery.qrDestinationUrl}>
                  {delivery.qrDestinationUrl}
                </a>
              </p>
            </section>
          )}
          <div className="lib-actions">
            <Button
              variant="outline"
              disabled={!access.editTools || busy || !selected}
              onClick={() => act("preview")}
            >
              Create private review link
            </Button>
          </div>
          {reviewId && (
            <Button
              disabled={!access.editTools || busy}
              onClick={() => act("revoke")}
            >
              Revoke review link
            </Button>
          )}
          {review && (
            <a href={review} target="_blank" rel="noreferrer">
              Open private review
            </a>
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
