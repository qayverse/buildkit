"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, reason } from "../../onboarding/store";
import { Skeleton, Button } from "../../controls";
import { ToolActions } from "./tool-actions";
import { History, ArrowUpRight } from "lucide-react";
type Detail = {
  id: string;
  name: string;
  status: string;
  revision: number;
  versions: {
    id: string;
    versionNumber: number;
    createdAt: string;
    checksum: string;
  }[];
};
export function Lifecycle({
  workspace,
  id,
  onChange,
  editable,
  canPublish,
}: {
  canPublish: boolean;
  workspace: string;
  editable: boolean;
  id: string;
  onChange: (message: string) => void;
}) {
  const [detail, set] = useState<Detail>(),
    [name, rename] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const lock = useRef(false);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    api<Detail>("/" + workspace + "/widgets/" + id)
      .then((value) => {
        if (active) {
          set(value);
          rename(value.name);
          warn("");
        }
      })
      .catch((e) => {
        if (active) warn(reason(e));
      });
    return () => {
      active = false;
    };
  }, [workspace, id, refresh]);
  async function saveName() {
    if (!editable || !detail || lock.current) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      await api<Detail>(
        "/" + workspace + "/widgets/" + id + "/rename",
        "PATCH",
        { name: name.trim() },
        detail.revision,
      );
      onChange("Tool renamed.");
    } catch (e) {
      warn(reason(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className="tool-management">
      {!detail && !error && <Skeleton label="Loading tool details" />}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => reload((n) => n + 1)}
          >
            Reload latest tool
          </Button>
        </div>
      )}
      {detail && (
        <>
          <div className="tool-meta">
            <span className={"bk-badge " + detail.status}>{detail.status}</span>
            <small>Revision {detail.revision}</small>
            <Link
              href={
                "/workspaces/builder?workspace=" + workspace + "&tool=" + id
              }
            >
              {editable ? "Edit tool" : "View tool"} <ArrowUpRight size={15} />
            </Link>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <label>
              Tool name
              <input
                disabled={!editable || busy}
                value={name}
                maxLength={120}
                required
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <Button
              type="submit"
              disabled={
                !editable || busy || !name.trim() || name.trim() === detail.name
              }
            >
              Save name
            </Button>
          </form>
          {editable && (
            <ToolActions
              workspace={workspace}
              tool={detail}
              canPublish={canPublish}
              disabled={busy}
              onPending={wait}
              onChange={onChange}
            />
          )}
          <div className="tool-version-list">
            <h3>
              <History size={16} /> Saved versions{" "}
              <span>{detail.versions.length}</span>
            </h3>
            {!detail.versions.length && (
              <p>
                No saved versions yet. Save a version from the editor when your
                draft is ready.
              </p>
            )}
            {detail.versions.map((v) => (
              <div key={v.id} className="version-item">
                <strong>Version {v.versionNumber}</strong>
                <time dateTime={v.createdAt}>
                  {new Date(v.createdAt).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
