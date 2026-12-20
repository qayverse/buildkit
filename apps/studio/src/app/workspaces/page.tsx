"use client";
import { DemoBanner } from "../demo-banner";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AccountMenu } from "../account/account";
import Link from "next/link";
import "./directory.css";
import {
  ArrowRight,
  Building2,
  Plus,
  Layers3,
  LockKeyhole,
} from "lucide-react";
import { Brand } from "../shared";
import { Field, Button, Loader } from "../controls";
import { api, isId, reason, Failure, type Session } from "../onboarding/store";
import "../onboarding/setup.css";
import { WorkspaceRail } from "../workspace-navigation";
import { WorkspaceActions } from "./workspace-actions";
import { Dashboard, useOverview } from "./dashboard";
import { workspaceAccess, type Access } from "./access";
import type { Bootstrap } from "./settings/types";
import { readSetup } from "../onboarding/discovery";

type CreationQuota = {
  used: number;
  limit: number;
  tier: string;
  billingWorkspace?: string;
};
type Workspace = { id: string; name: string; status: string };
export default function Workspaces() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedWorkspace = params.get("workspace");
  const requestedView = params.get("view") ?? "Overview";
  const report = useOverview(
    requestedWorkspace && isId(requestedWorkspace) ? requestedWorkspace : null,
    requestedView,
  );
  const inFlight = useRef(false);
  const [quota, setQuota] = useState<CreationQuota>();
  const full = !!quota && quota.used >= quota.limit;
  const [cursor, paginate] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [failure, setFailure] = useState(0);
  const [items, set] = useState<Workspace[]>(),
    [sessions, list] = useState<Session[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [access, setAccess] = useState<Access>();
  const [name, setName] = useState("");
  const [workspace, select] = useState("");
  const [fetchAttempt, retryFetch] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    warn("");
    setFailure(0);
    select("");
    setAccess(undefined);
    list(undefined);
    if (requestedWorkspace) set(undefined);
    async function load() {
      const id = requestedWorkspace;
      if (id) {
        if (!isId(id)) throw Error();
        const settings = await api<Bootstrap>(
          "/" + id + "/settings",
          "GET",
          undefined,
          undefined,
          controller.signal,
        );
        const permissions = workspaceAccess(settings);
        if (!active) return;
        select(id);
        setName(settings.profile.legalName);
        setAccess(permissions);
        const result = permissions.editTools
          ? await api<{ items: Session[] }>(
              "/" + id + "/discovery-sessions",
              "GET",
              undefined,
              undefined,
              controller.signal,
            )
          : { items: [] };

        const rows = result.items
          .filter(
            (s) =>
              s.status === "completed" ||
              (s.status === "in_progress" &&
                Date.parse(s.expiresAt) > Date.now()),
          )
          .map((s) => {
            if (
              s.workspaceId !== id ||
              !isId(s.id) ||
              !Number.isFinite(Date.parse(s.updatedAt))
            )
              throw Error();
            if (s.answers.studio) readSetup(s.answers.studio);
            return s;
          });
        if (active) {
          list(rows);
        }
      } else {
        const result = await api<{
          creationQuota?: CreationQuota | null;
          items: Workspace[];
          nextCursor: string | null;
        }>(
          "?limit=25" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        );
        if (active) {
          setQuota(result.creationQuota ?? undefined);
          set(result.items.filter((w) => w.status === "active" && isId(w.id)));
          setNextCursor(result.nextCursor);
        }
      }
    }
    load().catch((e) => {
      if (active) {
        warn(reason(e));
        setFailure(e instanceof Failure ? e.status : 0);
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [cursor, requestedWorkspace, fetchAttempt]);
  if (
    requestedWorkspace &&
    isId(requestedWorkspace) &&
    !error &&
    (workspace !== requestedWorkspace ||
      !access ||
      (!access.businessReady && !sessions))
  )
    return (
      <div className="app-shell">
        <WorkspaceRail workspace={requestedWorkspace} />
        <main className="app-main lib">
          <Loader label="Loading workspace" />
        </main>
      </div>
    );
  if (
    workspace === requestedWorkspace &&
    access &&
    (!error || access.businessReady) &&
    ![401, 403, 404].includes(failure)
  )
    return (
      <Dashboard
        key={workspace}
        name={name}
        workspace={workspace}
        report={report}
        sessions={sessions ?? []}
        setupError={error}
        access={access}
        initialView={requestedView}
      />
    );
  return (
    <main className="workspace-directory">
      <div className="directory-bar workspace-topbar" role="banner">
        <Brand />
        <WorkspaceActions
          workspace=""
          canEdit={false}
          recent={[]}
          onRefresh={() => retryFetch((n) => n + 1)}
        />
        <AccountMenu />
      </div>
      <DemoBanner />
      <div className="directory-main">
        <h1>{workspace ? "Workspace dashboard" : "Your workspaces"}</h1>
        {error && (
          <div role="alert">
            {error} {failure === 401 && <Link href="/sign-in">Sign in</Link>}{" "}
            {[403, 404].includes(failure) && (
              <Link href="/workspaces">Choose a workspace</Link>
            )}
            <Button
              variant="outline"
              onClick={() => {
                warn("");
                retryFetch((n) => n + 1);
              }}
            >
              Reload
            </Button>
          </div>
        )}
        {!items && !sessions && !error && <Loader label="Loading workspace" />}
        {items && (
          <>
            <p>Open a workspace to manage its tools, leads and settings.</p>
            <div className="directory-grid">
              <section className="directory-panel">
                <h2>
                  <Layers3 size={19} />
                  Workspace list
                </h2>
                {!items.length && (
                  <p>No workspaces yet. Create one to get started.</p>
                )}
                <div className="directory-list">
                  {items.map((w) => (
                    <Link
                      className="directory-link"
                      href={"/workspaces?workspace=" + w.id}
                      key={w.id}
                    >
                      <span className="directory-tile" aria-hidden>
                        {w.name.trim().slice(0, 1).toUpperCase() || "B"}
                      </span>
                      <span className="directory-meta">
                        <strong>{w.name}</strong>
                        <small>Open workspace</small>
                      </span>
                      <ArrowRight />
                    </Link>
                  ))}
                </div>
                <div className="directory-pages">
                  {cursor && (
                    <Button variant="outline" onClick={() => paginate("")}>
                      First page
                    </Button>
                  )}
                  {nextCursor && (
                    <Button
                      variant="outline"
                      onClick={() => paginate(nextCursor)}
                    >
                      More workspaces
                    </Button>
                  )}
                </div>
              </section>
              <section className="directory-panel directory-create">
                <h2>
                  <Building2 size={19} />
                  New workspace
                </h2>
                {quota && (
                  <div className="directory-quota">
                    <div>
                      <strong>{quota.tier.replace("_", "-")} plan</strong>
                      <span>
                        {quota.used} / {quota.limit} owned
                      </span>
                    </div>
                    <progress
                      aria-label="Owned workspaces"
                      max={quota.limit}
                      value={Math.min(quota.used, quota.limit)}
                    />
                    <p>Shared workspaces don’t count towards your limit.</p>
                  </div>
                )}
                {full ? (
                  <div className="directory-full">
                    <h3>
                      <LockKeyhole size={16} />
                      Workspace limit reached
                    </h3>
                    <p>
                      {quota?.tier === "white_label"
                        ? "Contact sales to discuss additional capacity."
                        : "Choose a higher plan to create more workspaces."}
                    </p>
                    {quota?.billingWorkspace &&
                      isId(quota.billingWorkspace) && (
                        <Link
                          className="primary"
                          href={
                            "/billing?workspace=" +
                            quota.billingWorkspace +
                            "&tab=Plans"
                          }
                        >
                          View plans <ArrowRight size={16} />
                        </Link>
                      )}
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (inFlight.current) return;
                      const name = String(
                        new FormData(e.currentTarget).get("business"),
                      ).trim();
                      if (!name) return warn("Enter a workspace name.");
                      inFlight.current = true;
                      wait(true);
                      warn("");
                      try {
                        const created = await api<Workspace>("", "POST", {
                          name,
                          slug: "studio-" + crypto.randomUUID(),
                        });
                        if (!isId(created.id)) throw Error();
                        router.push("/onboarding?workspace=" + created.id);
                      } catch (e) {
                        if (
                          e instanceof Failure &&
                          e.code === "WORKSPACE_LIMIT_REACHED"
                        ) {
                          warn(
                            "Workspace limit reached. Refreshing your plan details.",
                          );
                          retryFetch((n) => n + 1);
                        } else warn(reason(e));
                        wait(false);
                        inFlight.current = false;
                      }
                    }}
                  >
                    <Field
                      label="New workspace name"
                      name="business"
                      placeholder="e.g. Forma Studio"
                      required
                      maxLength={60}
                    />
                    <Button type="submit" disabled={busy}>
                      <Plus />
                      {busy ? "Creating…" : "Create workspace"}
                    </Button>
                  </form>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
