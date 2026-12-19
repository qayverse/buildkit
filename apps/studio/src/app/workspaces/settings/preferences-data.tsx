"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Overlay, Skeleton } from "../../controls";
import { settingsApi as call, failure, SettingsError } from "./client";
import { type Context, stamp } from "./types";
type Preferences = {
  enabled: boolean;
  weeklyDigest: boolean;
  nextDigestAt: string | null;
  email: string | null;
  deliveryMode: string;
};
export function Notifications({ base, data, busy, act }: Context) {
  const [value, setValue] = useState<Preferences>(),
    [error, setError] = useState("");
  const allowed = data.role !== "analyst";
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    call<Preferences>(base + "/notifications/preferences")
      .then((value) => {
        if (active) setValue(value);
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [allowed, base]);
  async function change(key: "enabled" | "weeklyDigest", enabled: boolean) {
    if (!value || busy) return;
    const old = value;
    setValue({ ...old, [key]: enabled });
    await act(async () => {
      try {
        setValue(
          await call<Preferences>(base + "/notifications/preferences", "PUT", {
            [key]: enabled,
          }),
        );
      } catch (e) {
        setValue(old);
        throw e;
      }
    }, "Notification preference saved.");
  }
  return (
    <>
      <h3>Stay in the loop</h3>
      {error && (
        <p role="alert">
          {error}
          <Button
            onClick={() =>
              void act(
                async () =>
                  setValue(
                    await call<Preferences>(
                      base + "/notifications/preferences",
                    ),
                  ),
                "",
              )
            }
          >
            Retry
          </Button>
        </p>
      )}
      {!allowed ? (
        <p>Email notifications are available to owners, admins and editors.</p>
      ) : !value && !error ? (
        <Skeleton />
      ) : (
        value && (
          <fieldset disabled={busy}>
            <label className="settings-check">
              <input
                type="checkbox"
                checked={value.enabled}
                onChange={(e) => void change("enabled", e.target.checked)}
              />
              Email me when a customer submits a quote
            </label>
            <label className="settings-check">
              <input
                type="checkbox"
                checked={value.weeklyDigest}
                onChange={(e) => void change("weeklyDigest", e.target.checked)}
              />
              Send me a weekly activity digest
            </label>
            <p>
              One useful summary of visitors, calculations and inquiries. Every
              Monday at 09:00 UTC.
            </p>
            {value.nextDigestAt && (
              <p>Next digest: {stamp(value.nextDigestAt)}</p>
            )}
            <div className="settings-footnote">
              <p>
                {value.deliveryMode === "capture"
                  ? "Local delivery is active. Emails are captured in the development mailbox."
                  : "Emails are delivered through the configured email provider."}{" "}
                Opt out here or use the unsubscribe link in any notification.
              </p>
            </div>
          </fieldset>
        )
      )}
    </>
  );
}
export function DataControls({ base, data, busy, act }: Context) {
  const dialog = useRef<HTMLDialogElement>(null),
    [request, setRequest] = useState<{
      id: string;
      token: string;
      scope: string;
    }>(),
    [confirmation, setConfirmation] = useState("");
  async function prepare(scope: string) {
    await act(async () => {
      const row = await call<{ id: string; token: string }>(
        scope === "workspace"
          ? base + "/data/deletion"
          : "/api/settings/account/deletions",
        "POST",
        {},
      );
      setRequest({ ...row, scope });
      setConfirmation("");
      dialog.current?.showModal();
    }, "");
  }
  async function download() {
    await act(async () => {
      const response = await fetch(base + "/data/export", {
        cache: "no-store",
        signal: AbortSignal.timeout(70000),
      });
      if (!response.ok) throw new SettingsError(response.status);
      if (!response.body) throw Error();
      const reader = response.body.getReader();
      let size = 0;
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.length;
          if (size > 128 * 1024 * 1024) throw Error("Export too large");
          chunks.push(new Uint8Array(part.value));
        }
      } finally {
        await reader.cancel();
        reader.releaseLock();
      }
      const blob = new Blob(chunks, { type: "application/x-ndjson" });
      const tail = await blob.slice(-512).text();
      if (!tail.trimEnd().split("\n").at(-1)?.includes('"type":"complete"'))
        throw Error("Incomplete export");
      const href = URL.createObjectURL(blob),
        anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = "buildkit-workspace.ndjson";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    }, "Complete workspace export downloaded, including uploaded source files.");
  }
  return (
    <>
      <section className="panel lib-card">
        <small>YOUR DATA, UNDER YOUR CONTROL</small>
        <h2>Workspace export</h2>
        <p>
          Download workspace records and uploaded documents in a portable NDJSON
          archive. Signing keys, invitation tokens and internal delivery leases
          are excluded.
        </p>
        <Button
          variant="outline"
          disabled={busy || !data.permissions.exportData}
          onClick={() => void download()}
        >
          Export workspace data
        </Button>
        {!data.permissions.exportData && (
          <p>Only workspace owners can export all workspace data.</p>
        )}
      </section>
      <section id="danger-zone" className="panel lib-card settings-danger">
        <h2>Danger Zone</h2>
        <p>
          Deletion is permanent. A confirmation is required before records and
          private files are removed. Export anything you need first. Cancel
          active subscriptions and resolve pending Polar checkouts before
          deleting a workspace.
        </p>
        <div className="bk-line">
          {data.permissions.deleteWorkspace && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void prepare("workspace")}
            >
              Delete workspace
            </Button>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void prepare("account")}
          >
            Delete my account
          </Button>
        </div>
        <p>
          Transfer ownership or delete your owned workspaces before deleting
          your account.
        </p>
      </section>
      <Overlay panel={dialog} title="Confirm permanent deletion">
        <h2>
          Delete{" "}
          {request?.scope === "workspace"
            ? data.workspace.name
            : "your account"}
          ?
        </h2>
        <p>
          This permanently removes{" "}
          {request?.scope === "workspace"
            ? "the workspace, its tools, inquiries and uploaded files"
            : "your application profile and team access"}
          . Hosted account-provider deletion is verified separately when
          configured.
        </p>
        <label>
          Type {request?.scope === "workspace" ? data.workspace.name : "DELETE"}{" "}
          to confirm
          <input
            autoComplete="off"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        <div className="bk-line">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={
              busy ||
              confirmation !==
                (request?.scope === "workspace"
                  ? data.workspace.name
                  : "DELETE")
            }
            onClick={() =>
              void act(async () => {
                if (!request) return;
                await call(
                  "/api/settings/account/deletions/" + request.id + "/confirm",
                  "POST",
                  { token: request.token, confirmation },
                );
                dialog.current?.close();
                location.assign(
                  request.scope === "workspace" ? "/workspaces" : "/sign-in",
                );
              }, "Deletion confirmed. Background cleanup has started.")
            }
          >
            Confirm permanent deletion
          </Button>
        </div>
      </Overlay>
    </>
  );
}
