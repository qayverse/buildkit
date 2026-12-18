"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, reason } from "../../onboarding/store";
import { Overlay, Button } from "../../controls";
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
}: {
  workspace: string;
  id: string;
  onChange: () => void;
}) {
  const [detail, set] = useState<Detail>(),
    [name, rename] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [action, ask] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    api<Detail>("/" + workspace + "/widgets/" + id)
      .then((value) => {
        if (active) {
          set(value);
          rename(value.name);
        }
      })
      .catch((e) => {
        if (active) warn(reason(e));
      });
    return () => {
      active = false;
    };
  }, [workspace, id]);
  async function mutate(kind: string) {
    if (!detail || busy) return;
    wait(true);
    warn("");
    try {
      const result = await api<Detail>(
        "/" +
          workspace +
          "/widgets/" +
          id +
          (kind === "delete" ? "" : "/" + kind),
        kind === "delete" ? "DELETE" : kind === "rename" ? "PATCH" : "POST",
        kind === "rename"
          ? { name }
          : kind === "duplicate"
            ? { slug: "copy-" + crypto.randomUUID() }
            : {},
        detail.revision,
      );
      dialog.current?.close();
      if (kind !== "delete" && kind !== "duplicate") {
        set(result);
        rename(result.name);
      }
      onChange();
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel lib-card">
      <h2>Tool details</h2>
      {error && <p role="alert">{error}</p>}
      {detail && (
        <>
          <small>
            {detail.status} · Revision {detail.revision}
          </small>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutate("rename");
            }}
          >
            <label>
              Tool name
              <input
                value={name}
                maxLength={120}
                required
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <Button
              type="submit"
              disabled={busy || !name.trim() || name === detail.name}
            >
              Save tool name
            </Button>
          </form>
          <div className="lib-actions">
            <Button disabled={busy} onClick={() => mutate("duplicate")}>
              Duplicate tool
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                ask(detail.status === "archived" ? "restore" : "archive");
                dialog.current?.showModal();
              }}
            >
              {detail.status === "archived" ? "Restore tool" : "Archive tool"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                ask("delete");
                dialog.current?.showModal();
              }}
            >
              Delete tool
            </Button>
          </div>
          <Link
            href={"/workspaces/builder?workspace=" + workspace + "&tool=" + id}
          >
            Edit connected draft
          </Link>
          <h3>Saved versions</h3>
          {detail.versions.map((v) => (
            <p key={v.id}>
              Version {v.versionNumber} ·{" "}
              {new Date(v.createdAt).toLocaleString()}
            </p>
          ))}
        </>
      )}
      <Overlay panel={dialog} title="tool action">
        <h2>Confirm {action}</h2>
        <p>{detail?.name} · Changes are saved to this workspace.</p>
        <Button disabled={busy} onClick={() => dialog.current?.close()}>
          Cancel
        </Button>
        <Button disabled={busy} onClick={() => mutate(action)}>
          Confirm {action}
        </Button>
      </Overlay>
    </section>
  );
}
