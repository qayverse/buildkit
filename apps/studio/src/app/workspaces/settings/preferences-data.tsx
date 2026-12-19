"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Overlay, Skeleton } from "../../controls";
import { Download, ShieldAlert } from "lucide-react";
import { settingsApi as call, failure } from "./client";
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
      {allowed && (
        <p>
          Changes save automatically{value?.email ? " for " + value.email : ""}.
        </p>
      )}
      {error && (
        <p role="alert">
          {error}
          <Button
            onClick={() =>
              void act(async () => {
                setValue(
                  await call<Preferences>(base + "/notifications/preferences"),
                );
                setError("");
              }, "")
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
              <span>
                <strong>New quote requests</strong>
                <small>Email me when a customer submits a quote</small>
              </span>
              <input
                type="checkbox"
                aria-label="Email me when a customer submits a quote"
                checked={value.enabled}
                onChange={(e) => void change("enabled", e.target.checked)}
              />
            </label>
            <label className="settings-check">
              <span>
                <strong>Weekly activity digest</strong>
                <small>
                  Visitors, calculations and inquiries every Monday at 09:00
                  UTC.
                </small>
              </span>
              <input
                type="checkbox"
                aria-label="Send me a weekly activity digest"
                checked={value.weeklyDigest}
                onChange={(e) => void change("weeklyDigest", e.target.checked)}
              />
            </label>
            {value.nextDigestAt && (
              <p>Next digest: {stamp(value.nextDigestAt)}</p>
            )}
            {value.deliveryMode === "capture" && (
              <p>Test emails go to the development mailbox.</p>
            )}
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
  return (
    <>
      <section className="panel lib-card export-soon">
        <h2>
          <Download size={19} />
          Workspace export
        </h2>
        <p>
          Download your workspace records and uploaded files in one archive.
        </p>
        <div className="export-action">
          <Button variant="outline" disabled aria-describedby="export-note">
            Export workspace data
          </Button>
          <span id="export-note">Coming soon</span>
        </div>
      </section>
      <section id="danger-zone" className="panel lib-card settings-danger">
        <h2>
          <ShieldAlert size={19} />
          Permanent deletion
        </h2>
        <p>
          Deletion is permanent. A confirmation is required before records and
          private files are removed. Save a copy of anything you need first.
          Cancel active subscriptions and resolve pending Polar checkouts before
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
