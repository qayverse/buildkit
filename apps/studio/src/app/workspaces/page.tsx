"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { Brand } from "../shared";
import { Field, Button, Skeleton } from "../controls";
import { api, isId, reason, type Session } from "../onboarding/store";
import "../onboarding/setup.css";

type Workspace = { id: string; name: string; status: string };
export default function Workspaces() {
  const router = useRouter();
  const [items, set] = useState<Workspace[]>(),
    [sessions, list] = useState<Session[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [workspace, select] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      const id = new URLSearchParams(location.search).get("workspace");
      if (id) {
        if (!isId(id)) throw Error();
        const result = await api<{ items: Session[] }>(
          "/" + id + "/discovery-sessions",
        );
        if (active) {
          select(id);
          list(
            result.items.filter(
              (s) =>
                s.status !== "in_progress" ||
                Date.parse(s.expiresAt) > Date.now(),
            ),
          );
        }
      } else {
        const result = await api<{ items: Workspace[] }>("?limit=100");
        if (active)
          set(result.items.filter((w) => w.status === "active" && isId(w.id)));
      }
    }
    load().catch((e) => {
      if (active) warn(reason(e));
    });
    return () => {
      active = false;
    };
  }, []);
  const current = sessions?.filter(
    (s) => s.status === "in_progress" && s.answers.studio,
  );
  return (
    <main className="ob">
      <div className="ob-top">
        <Brand />
        <Link href="/sign-in?step=account">Your account</Link>
      </div>
      <div className="ob-directory">
        <h1>{workspace ? "Workspace dashboard" : "Your workspaces"}</h1>
        {error && (
          <div role="alert">
            {error}{" "}
            <Button variant="outline" onClick={() => location.reload()}>
              Reload
            </Button>
          </div>
        )}
        {!items && !sessions && !error && <Skeleton />}
        {items && (
          <>
            <p>Choose where to save your setup or create a workspace.</p>
            {items.map((w) => (
              <a
                className="ob-row"
                href={"/workspaces?workspace=" + w.id}
                key={w.id}
              >
                <Building2 />
                {w.name}
                <ArrowRight />
              </a>
            ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const name = String(
                  new FormData(e.currentTarget).get("business"),
                ).trim();
                if (!name) return warn("Enter a workspace name.");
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
        {sessions && (
          <>
            <p>Business setup and drafts in this workspace</p>
            {current?.map((s) => (
              <a
                key={s.id}
                className="ob-row"
                href={"/onboarding?workspace=" + workspace + "&session=" + s.id}
              >
                Resume {s.answers.studio?.business || "setup"}
                <ArrowRight />
              </a>
            ))}
            {sessions
              .filter((s) => s.status === "completed")
              .map((s) => (
                <div key={s.id} className="ob-row">
                  <Building2 />
                  {s.answers.studio?.name || "Untitled tool"}
                  <small>Draft</small>
                </div>
              ))}
            {sessions.length === 0 && (
              <p>No drafts yet. Start by setting up your business.</p>
            )}
            <div className="ob-nav">
              <a href="/workspaces">All workspaces</a>
              <Link
                className="primary"
                href={"/onboarding?workspace=" + workspace}
              >
                Start setup <ArrowRight />
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
