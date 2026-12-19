"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { Brand } from "../shared";
import { Field, Button, Skeleton } from "../controls";
import { api, isId, reason, Failure, type Session } from "../onboarding/store";
import "../onboarding/setup.css";
import { Dashboard } from "./dashboard";
import { workspaceAccess, type Access } from "./access";
import type { Bootstrap } from "./settings/types";
import { readSetup } from "../onboarding/discovery";

type Workspace = { id: string; name: string; status: string };
export default function Workspaces() {
  const router = useRouter();
  const inFlight = useRef(false);
  const [cursor, paginate] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [items, set] = useState<Workspace[]>(),
    [sessions, list] = useState<Session[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [access, setAccess] = useState<Access>();
  const [name, setName] = useState("");
  const [workspace, select] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      const id = new URLSearchParams(location.search).get("workspace");
      if (id) {
        if (!isId(id)) throw Error();
        const settings = await api<Bootstrap>("/" + id + "/settings");
        const permissions = workspaceAccess(settings);
        const result = permissions.editTools
          ? await api<{ items: Session[] }>("/" + id + "/discovery-sessions")
          : { items: [] };
        const profile = settings.profile;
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
          select(id);
          setAccess(permissions);
          setName(profile.legalName);
          list(rows);
        }
      } else {
        const result = await api<{
          items: Workspace[];
          nextCursor: string | null;
        }>(
          "?limit=25" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
        );
        if (active) {
          set(result.items.filter((w) => w.status === "active" && isId(w.id)));
          setNextCursor(result.nextCursor);
        }
      }
    }
    load().catch((e) => {
      if (active) {
        warn(reason(e));
        setExpired(e instanceof Failure && e.status === 401);
      }
    });
    return () => {
      active = false;
    };
  }, [cursor]);
  if (sessions && access)
    return (
      <Dashboard
        key={workspace}
        name={name}
        workspace={workspace}
        sessions={sessions}
        access={access}
        initialView={
          new URLSearchParams(window.location.search).get("view") ?? "Overview"
        }
      />
    );
  return (
    <main className="ob">
      <div className="ob-top">
        <Brand />
        <Link href="/account">Your account</Link>
      </div>
      <div className="ob-directory">
        <h1>{workspace ? "Workspace dashboard" : "Your workspaces"}</h1>
        {error && (
          <div role="alert">
            {error} {expired && <Link href="/sign-in">Sign in</Link>}
            <Button variant="outline" onClick={() => location.reload()}>
              Reload
            </Button>
          </div>
        )}
        {!items && !sessions && !error && <Skeleton />}
        {items && (
          <>
            <p className="ob-directory-sub">Choose a workspace to continue, or create one for a new business.</p>
            {!items.length && (
              <p>No workspaces yet. Create your first workspace below.</p>
            )}
            <div className="ob-workspace-grid">
              {items.map((w) => (
                <a
                  className="ob-workspace-card"
                  href={"/workspaces?workspace=" + w.id}
                  key={w.id}
                >
                  <span className="ob-workspace-tile" aria-hidden>
                    {w.name.trim().slice(0, 1).toUpperCase() || "B"}
                  </span>
                  <span className="ob-workspace-meta">
                    <strong>{w.name}</strong>
                    <small>Open workspace</small>
                  </span>
                  <ArrowRight />
                </a>
              ))}
            </div>
            <div className="lib-actions">
              {cursor && (
                <Button variant="outline" onClick={() => paginate("")}>
                  First page
                </Button>
              )}
              {nextCursor && (
                <Button variant="outline" onClick={() => paginate(nextCursor)}>
                  More workspaces
                </Button>
              )}
            </div>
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
                  warn(reason(e));
                  wait(false);
                  inFlight.current = false;
                }
              }}
            >
              <Field
                label="New workspace name"
                name="business"
                required
                maxLength={60}
              />
              <Button type="submit" disabled={busy}>
                <Plus />
                {busy ? "Creating…" : "Create workspace"}
              </Button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
