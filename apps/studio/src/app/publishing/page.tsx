"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ConnectedPublishing } from "./connected";
import { Distribution, safeLink, type Delivery } from "./distribution";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Check, ShieldCheck, ArrowUpRight, Globe } from "lucide-react";
import { Brand, Test, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { Overlay } from "../controls";
import { initial, type Tool } from "../model";
import {
  snapshot,
  checksum,
  check,
  differences,
  type Settings,
  type Release,
  type Publication,
} from "./release";
import "../library/library.css";
import "./publishing.css";
export default function Publishing() {
  return (
    <Suspense fallback={<p role="status">Loading publishing...</p>}>
      <PublishingRoute />
    </Suspense>
  );
}
function PublishingRoute() {
  const params = useSearchParams();
  return params.has("workspace") ? (
    <ConnectedPublishing />
  ) : (
    <LocalPublishing />
  );
}
function LocalPublishing() {
  const { data, save, error, fallback } = useWorkspace();
  if (!data || error) return fallback;
  const id = new URLSearchParams(location.search).get("id"),
    tool = data.tools.find((t) => t.id === id);
  if (!tool)
    return (
      <main className="lib">
        <h1>Tool unavailable</h1>
        <Link href="/tools">My tools</Link>
      </main>
    );
  return (
    <Editor
      key={tool.id}
      tool={tool}
      persist={(publication, restore) =>
        save({
          ...data,
          tools: data.tools.map((t) =>
            t.id === tool.id ? { ...t, ...restore, publication } : t,
          ),
        })
      }
    />
  );
}
function Editor({
  tool,
  persist,
}: {
  tool: Tool;
  persist: (p: Publication, restore?: Partial<Tool>) => boolean;
}) {
  const initialSettings: Settings = tool.publication?.settings ?? {
    slug:
      tool.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 64) || "my-tool",
    title: tool.name,
    origins: "",
    indexable: false,
  };
  const [settings, set] = useState(initialSettings),
    [tab, show] = useState("Review"),
    [reviewer, name] = useState(""),
    [confirmed, confirm] = useState(false),
    [status, notify] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [device, size] = useState("Desktop"),
    [selected, select] = useState(0),
    [action, ask] = useState(""),
    [expiry, expires] = useState("24 hours");
  const [delivery, setDelivery] = useState<Delivery>(),
    [reviewLink, setReviewLink] = useState<{ url: string; token: string }>();
  const dialog = useRef<HTMLDialogElement>(null),
    preview = useRef<HTMLDialogElement>(null),
    controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const releases = tool.publication?.releases ?? [],
    current = snapshot(tool),
    problems = check(tool, settings);
  const latest = releases[0],
    same =
      latest &&
      JSON.stringify(latest.snapshot) === JSON.stringify(current) &&
      JSON.stringify(latest.settings) === JSON.stringify(settings);
  const compared = releases[selected];
  function configure(change: Partial<Settings>) {
    set({ ...settings, ...change });
    confirm(false);
    notify("");
  }
  async function request(kind: string) {
    const requestController = new AbortController();
    controller.current = requestController;
    wait(true);
    warn("");
    notify("");
    const timeout = setTimeout(() => requestController.abort(), 15000);
    try {
      const response = await fetch("/api/publishing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: kind,
          toolId: tool.id,
          releaseId: (kind === "rollback" ? compared : latest)?.id,
          checksum: (kind === "rollback" ? compared : latest)?.checksum,
          token: kind === "revoke-review-link" ? reviewLink?.token : undefined,
          expiry,
        }),
        signal: requestController.signal,
      });
      if (!response.ok)
        throw Error(
          response.status === 401
            ? "Sign in again to continue."
            : response.status === 409
              ? "The saved version changed. Reload and review it again."
              : "Publishing and sharing are awaiting connection. Your reviewed version is saved on this device.",
        );
      const text = await response.text();
      if (text.length > 300000)
        throw Error("The publishing response is too large.");
      const result = JSON.parse(text);
      if (
        controller.current !== requestController ||
        requestController.signal.aborted
      )
        return;
      if (kind === "create-review-link") {
        if (typeof result.token !== "string" || result.token.length > 256)
          throw Error("Invalid review link response.");
        setReviewLink({ url: safeLink(result.url), token: result.token });
        notify("Client review link created.");
      } else if (kind === "revoke-review-link") {
        setReviewLink(undefined);
        notify("Review link revoked.");
      } else if (kind === "unpublish") {
        setDelivery(undefined);
        notify("Service confirmed unpublication.");
      } else {
        if (
          result.checksum !==
          (kind === "rollback" ? compared : latest)?.checksum
        )
          throw Error("The service version differs from the reviewed version.");
        const qr =
          typeof result.qr === "string" &&
          /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(result.qr)
            ? result.qr
            : undefined;
        setDelivery({ url: safeLink(result.url), qr });
        notify("Service confirmed publication.");
      }
    } catch (e) {
      if (controller.current === requestController)
        warn(
          requestController.signal.aborted
            ? "Request timed out. Try again."
            : e instanceof Error
              ? e.message
              : "Couldn’t complete the request.",
        );
    } finally {
      clearTimeout(timeout);
      if (controller.current === requestController) {
        wait(false);
        controller.current = null;
      }
    }
  }
  return (
    <main className="lib publishing">
      <Brand />
      <nav>
        <Link href={"/tools/detail?id=" + encodeURIComponent(tool.id)}>
          Tool details
        </Link>
        <Link href={"/builder?id=" + encodeURIComponent(tool.id)}>
          Visual builder
        </Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>{tool.name}</small>
          <h1>Ready for your customers</h1>
          <p>
            Review the experience, approve a version and prepare its release.
          </p>
        </div>
        <button
          className="primary"
          onClick={() => preview.current?.showModal()}
        >
          Customer preview <ArrowUpRight />
        </button>
      </div>
      <div className="publish-summary">
        <span>
          <ShieldCheck />
          {same ? "Current version reviewed" : "Review required"}
        </span>
        <span>
          <Globe />
          {delivery
            ? "Public URL available"
            : "Publishing service awaiting connection"}
        </span>
      </div>
      <div className="lib-actions">
        {["Review", "Settings", "Share & embed", "Versions"].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              show(t);
              warn("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status">{status}</p>
      {tab === "Review" && (
        <div className="publish-grid">
          <section className="panel lib-card">
            <h2>Pre-publish checks</h2>
            {problems.length ? (
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            ) : (
              <p>
                <Check />
                Tool configuration and publishing settings passed local checks.
              </p>
            )}
            <h3>Business approval</h3>
            <label>
              Reviewer name
              <input
                maxLength={80}
                value={reviewer}
                onChange={(e) => {
                  name(e.target.value);
                  confirm(false);
                }}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              I checked the customer experience, prices and publishing settings.
            </label>
            <button
              className="secondary"
              disabled={
                busy ||
                !!problems.length ||
                !confirmed ||
                !reviewer.trim() ||
                releases.length >= 20
              }
              onClick={async () => {
                wait(true);
                warn("");
                try {
                  const release: Release = {
                    id: crypto.randomUUID(),
                    at: new Date().toISOString(),
                    checksum: await checksum(current, settings),
                    snapshot: current,
                    settings,
                    reviewer: reviewer.trim(),
                  };
                  if (persist({ settings, releases: [release, ...releases] })) {
                    notify("Reviewed version saved.");
                    confirm(false);
                  }
                } catch {
                  warn("Couldn’t save this review. Try again.");
                } finally {
                  wait(false);
                }
              }}
            >
              Save reviewed version
            </button>
            {releases.length >= 20 && (
              <p>The local history has reached its 20-version limit.</p>
            )}
          </section>
          <section className="panel lib-card publish-release">
            <h2>Release confirmation</h2>
            <p>
              {same
                ? "The saved review matches this draft and its settings."
                : "Save a reviewed version before requesting publication."}
            </p>
            {latest && (
              <p>
                Reviewed by {latest.reviewer} ·{" "}
                {new Date(latest.at).toLocaleString()}
              </p>
            )}
            <button
              className="primary"
              disabled={!same || busy || !!problems.length}
              onClick={() => {
                ask("Publish");
                dialog.current?.showModal();
              }}
            >
              Publish reviewed version
            </button>
            <p>
              Public delivery will become available when publishing is
              connected.
            </p>
          </section>
        </div>
      )}
      {tab === "Settings" && (
        <section className="panel lib-card">
          <h2>Publishing settings</h2>
          <label>
            Public title
            <input
              maxLength={80}
              value={settings.title}
              onChange={(e) => configure({ title: e.target.value })}
            />
          </label>
          <label>
            URL slug
            <input
              maxLength={64}
              value={settings.slug}
              onChange={(e) => configure({ slug: e.target.value })}
            />
          </label>
          <label>
            Allowed embed origins
            <textarea
              value={settings.origins}
              maxLength={4000}
              placeholder="https://example.com"
              onChange={(e) => configure({ origins: e.target.value })}
            />
          </label>
          <p>Leave empty to allow embedding on any site.</p>
          <label>
            <input
              type="checkbox"
              checked={settings.indexable}
              onChange={(e) => configure({ indexable: e.target.checked })}
            />
            Allow search engines to index the public tool
          </label>
          <button
            disabled={busy || !!problems.length}
            onClick={() => {
              if (persist({ settings, releases }))
                notify(
                  "Publishing settings saved. Review any changed version before publishing.",
                );
            }}
          >
            Save settings
          </button>
          {problems.map((p) => (
            <p key={p} role="alert">
              {p}
            </p>
          ))}
        </section>
      )}
      {tab === "Share & embed" && (
        <>
          <section className="panel lib-card">
            <h2>Client review link</h2>
            <p>
              Invite a client to review an approved version. Link access, expiry
              and revocation require the sharing service.
            </p>
            <Dropdown
              label="Link expiry"
              options={["1 hour", "24 hours", "7 days"]}
              value={expiry}
              onChange={expires}
            />
            <button
              disabled={!same || busy}
              onClick={() => request("create-review-link")}
            >
              Create approval link
            </button>
            {reviewLink && (
              <div>
                <a
                  href={reviewLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open client review
                </a>
                <button
                  disabled={busy}
                  onClick={() => request("revoke-review-link")}
                >
                  Revoke review link
                </button>
              </div>
            )}
          </section>
          <Distribution delivery={delivery} />
        </>
      )}
      {tab === "Versions" && (
        <section className="panel lib-card">
          <h2>Reviewed versions</h2>
          {!releases.length ? (
            <p>Save a reviewed version to start your history.</p>
          ) : (
            <>
              <Dropdown
                label="Compare version"
                options={releases.map(
                  (r, i) =>
                    "Version " + (releases.length - i) + " · " + r.reviewer,
                )}
                value={
                  "Version " +
                  (releases.length - selected) +
                  " · " +
                  compared.reviewer
                }
                onChange={(v) =>
                  select(releases.length - Number(v.split(" ")[1]))
                }
              />
              <p>
                {new Date(compared.at).toLocaleString()} · {compared.reviewer}
              </p>
              <details>
                <summary>Version checksum</summary>
                <code className="publish-hash">{compared.checksum}</code>
              </details>
              <h3>Changes in the current draft</h3>
              {JSON.stringify(compared.settings) !==
                JSON.stringify(settings) && <p>Publishing settings changed.</p>}
              <ul>
                {differences(compared.snapshot, current).map((k) => (
                  <li key={k}>{k} changed</li>
                ))}
              </ul>
              {!differences(compared.snapshot, current).length && (
                <p>Customer configuration matches this reviewed version.</p>
              )}
              <button
                onClick={() => {
                  ask("Restore draft");
                  dialog.current?.showModal();
                }}
              >
                Restore this version to draft
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  ask("Unpublish");
                  dialog.current?.showModal();
                }}
              >
                Request unpublish
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  ask("Rollback");
                  dialog.current?.showModal();
                }}
              >
                Request published rollback
              </button>
            </>
          )}
        </section>
      )}
      <Overlay panel={dialog} title="release confirmation">
        <h2>{action}</h2>
        <p>
          {action === "Restore draft"
            ? "Replace the current draft and settings with this reviewed version?"
            : "Confirm this request for the reviewed version. Publication is completed by the connected service."}
        </p>
        <div className="lib-actions">
          <button onClick={() => dialog.current?.close()}>Cancel</button>
          <button
            disabled={busy}
            onClick={() => {
              dialog.current?.close();
              if (action === "Restore draft" && compared) {
                if (
                  persist(
                    { settings: compared.settings, releases },
                    {
                      ...compared.snapshot,
                      savedAt: new Date().toISOString(),
                      rateSource: undefined,
                    },
                  )
                ) {
                  set(compared.settings);
                  notify("Reviewed version restored to draft.");
                }
              } else request(action.toLowerCase());
            }}
          >
            Confirm {action.toLowerCase()}
          </button>
        </div>
      </Overlay>
      <Overlay panel={preview} title="customer preview">
        <div className="heading">
          <h2>Customer preview</h2>
          <Dropdown
            label="Preview size"
            options={["Desktop", "Tablet", "Mobile"]}
            value={device}
            onChange={size}
          />
        </div>
        <div
          className="publish-preview"
          style={{
            maxWidth: { Desktop: 1000, Tablet: 680, Mobile: 360 }[device],
          }}
        >
          <Test
            key={JSON.stringify(current)}
            draft={{
              ...initial,
              ...current,
              name: settings.title,
              business: "Customer",
            }}
          />
        </div>
      </Overlay>
    </main>
  );
}
