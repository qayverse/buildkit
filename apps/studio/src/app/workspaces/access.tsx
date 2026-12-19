"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { api, isId, reason, Failure } from "../onboarding/store";
import { Brand } from "../shared";
import { Button, Skeleton } from "../controls";
import type { Bootstrap } from "./settings/types";

export type Access = ReturnType<typeof workspaceAccess>;
export function workspaceAccess(data: Pick<Bootstrap, "role" | "profile">) {
  return {
    role: data.role,
    editTools: ["owner", "admin", "editor"].includes(data.role),
    publishTools: ["owner", "admin"].includes(data.role),
    manageBilling: data.role === "owner",
    businessReady: !!data.profile.industryId,
  };
}
export async function loadAccess(workspace: string, signal?: AbortSignal) {
  return workspaceAccess(
    await api<Bootstrap>(
      `/${workspace}/settings`,
      "GET",
      undefined,
      undefined,
      signal,
    ),
  );
}
// These controls explain server permissions; the API independently authorizes every request.
export function WorkspaceAccess({
  children,
  require: required,
}: {
  children: (access: Access) => ReactNode;
  require?: "editTools" | "manageBilling";
}) {
  const [access, setAccess] = useState<Access>();
  const [error, warn] = useState("");
  const [failure, setFailure] = useState(0);
  const [workspace, setWorkspace] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const id = new URLSearchParams(location.search).get("workspace") ?? "";
    Promise.resolve()
      .then(() => {
        if (!isId(id)) throw new Error("Choose a workspace first.");
        return loadAccess(id, controller.signal);
      })
      .then((value) => {
        if (!controller.signal.aborted) {
          setAccess(value);
          setWorkspace(id);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setFailure(error instanceof Failure ? error.status : 0);
          warn(isId(id) ? reason(error) : "Choose a workspace to continue.");
        }
      });
    return () => controller.abort();
  }, []);
  const denied = access && required && !access[required];
  if (!access || denied)
    return (
      <main className="lib">
        <Brand />
        {denied ? (
          <>
            <h1>Access restricted</h1>
            <p>
              Your {access.role} role does not allow{" "}
              {required === "manageBilling"
                ? "billing management. Ask the workspace owner for help."
                : "this action. Ask an owner or admin for editing access."}
            </p>
          </>
        ) : error ? (
          <>
            <p role="alert">{error}</p>
            <Button onClick={() => location.reload()}>Try again</Button>
            {failure === 401 && <Link href="/sign-in">Sign in</Link>}
          </>
        ) : (
          <Skeleton />
        )}
        <Link
          href={
            workspace ? `/workspaces?workspace=${workspace}` : "/workspaces"
          }
        >
          {workspace ? "Open workspaces" : "Choose a workspace"}
        </Link>
      </main>
    );
  return children(access);
}
