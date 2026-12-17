"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { Brand } from "../shared";
import { Field, Button, Skeleton } from "../controls";
import { api, isId, reason, type Session } from "../onboarding/store";
import "../onboarding/setup.css";
import { Dashboard } from "./dashboard";
import { readSetup } from "../onboarding/discovery";

type Workspace = { id: string; name: string; status: string };
export default function Workspaces() {
  const router = useRouter();
  const [items, set] = useState<Workspace[]>(),
    [sessions, list] = useState<Session[]>(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [name, setName] = useState("");
  const [workspace, select] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      const id = new URLSearchParams(location.search).get("workspace");
      if (id) {
        if (!isId(id)) throw Error();
        const [result, profile] = await Promise.all([
          api<{ items: Session[] }>("/" + id + "/discovery-sessions"),
          api<{ legalName: string }>("/" + id + "/profile"),
        ]);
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
          setName(profile.legalName);
          list(rows);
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
  if (sessions)
    return (
      <Dashboard
        key={workspace}
        name={name}
        workspace={workspace}
        sessions={sessions}
      />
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
      </div>
    </main>
  );
}
