"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api, ApiError, message } from "./client";
import type { AuthSessionDto, WorkspaceDto } from "./contracts";
import { Brand } from "../shared";
import { Button, Field, Skeleton, State } from "../controls";

export type Access = {
  id: string;
  name: string;
  slug: string;
  role: "owner" | "admin" | "editor" | "analyst";
  email: string | null;
};
export function workspaceLink(path: string, id: string) {
  return `${path}?workspace=${encodeURIComponent(id)}`;
}

export function Failure({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <State
      failed
      title={
        error instanceof ApiError && error.status === 401
          ? "Sign in required"
          : "Could not load workspace"
      }
      detail={message(error)}
    >
      <div className="bk-line">
        {retry && (
          <Button variant="outline" onClick={retry}>
            Reload saved version
          </Button>
        )}
        <Link className="secondary" href="/sign-in">
          Account &amp; sign-in
        </Link>
      </div>
    </State>
  );
}

export function WorkspaceSelect({
  access,
  memberships,
}: {
  access: Access;
  memberships: AuthSessionDto["memberships"];
}) {
  return (
    <label className="cloud-workspaces">
      Workspace
      <select
        aria-label="Workspace"
        value={access.id}
        onChange={(e) => location.assign(workspaceLink("/", e.target.value))}
      >
        {memberships
          .filter(
            (m) => m.status === "active" && m.workspaceStatus === "active",
          )
          .map((m) => (
            <option key={m.workspaceId} value={m.workspaceId}>
              {m.workspaceName} ({m.workspaceSlug})
            </option>
          ))}
      </select>
    </label>
  );
}

function CreateWorkspace() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  return (
    <form
      className="panel settings"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = new FormData(e.currentTarget);
        setBusy(true);
        setError(undefined);
        try {
          const workspace = await api<WorkspaceDto>("workspaces", {
            method: "POST",
            body: JSON.stringify({
              name: form.get("name"),
              slug: form.get("slug"),
            }),
          });
          location.assign(workspaceLink("/", workspace.id));
        } catch (e) {
          setError(e);
          setBusy(false);
        }
      }}
    >
      <h2>Create a workspace</h2>
      <fieldset disabled={busy}>
        <Field name="name" label="Workspace name" required maxLength={120} />
        <Field
          name="slug"
          label="Workspace address"
          required
          minLength={2}
          maxLength={63}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          hint="Use lowercase letters, numbers and hyphens. This address must be unique."
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create workspace"}
        </Button>
      </fieldset>
      {error !== undefined && (
        <p role="alert">
          {message(error)} Reload before retrying if the connection was
          interrupted.
        </p>
      )}
    </form>
  );
}

export default function WorkspaceAccess({
  children,
}: {
  children: (
    access: Access,
    memberships: AuthSessionDto["memberships"],
  ) => ReactNode;
}) {
  const [session, setSession] = useState<AuthSessionDto>();
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<unknown>();
  const [attempt, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<AuthSessionDto>("auth/session", { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setSelected(new URLSearchParams(location.search).get("workspace"));
          setSession(value);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e);
      });
    return () => controller.abort();
  }, [attempt]);
  if (error !== undefined)
    return (
      <main className="cloud-gate">
        <Brand />
        <h1>Workspace access</h1>
        <Failure
          error={error}
          retry={() => {
            setError(undefined);
            reload(attempt + 1);
          }}
        />
        <Link href="/preview">Open sample preview</Link>
      </main>
    );
  if (!session)
    return (
      <main>
        <h1 className="sr-only">Loading account</h1>
        <Skeleton />
      </main>
    );
  const memberships = session.memberships.filter(
    (m) => m.status === "active" && m.workspaceStatus === "active",
  );
  const current = selected
    ? memberships.find((m) => m.workspaceId === selected)
    : memberships[0];
  if (!current)
    return (
      <main className="cloud-gate">
        <Brand />
        <h1>
          {selected ? "Workspace access unavailable" : "Your first workspace"}
        </h1>
        {selected ? (
          <State
            failed
            title="Workspace not available"
            detail="This account has no active membership in the selected workspace."
          >
            <Link href="/">Choose an available workspace</Link>
          </State>
        ) : (
          <>
            <p>
              Signed in as {session.user.email}. Create a workspace to save your
              tools.
            </p>
            <CreateWorkspace />
          </>
        )}
        <Link href="/sign-in?step=account">Manage account</Link>
      </main>
    );
  return children(
    {
      id: current.workspaceId,
      name: current.workspaceName,
      slug: current.workspaceSlug,
      role: current.role,
      email: session.user.email,
    },
    memberships,
  );
}

export { CreateWorkspace };
