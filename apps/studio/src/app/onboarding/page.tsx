"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import WorkspaceAccess, {
  Failure,
  workspaceLink,
  type Access,
} from "../cloud/access";
import { api, message, revision, templateIds } from "../cloud/client";
import type {
  BusinessProfileDto,
  CompleteOnboardingResponseDto,
  DiscoverySessionDto,
  TemplateSummaryDto,
} from "../cloud/contracts";
import { Button, Skeleton, State } from "../controls";
import { initial, type Draft } from "../model";
import SetupForm from "./setup-form";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function storedDraft(value: unknown): Draft {
  if (
    !record(value) ||
    value.version !== 1 ||
    typeof value.business !== "string" ||
    typeof value.industry !== "string" ||
    typeof value.name !== "string" ||
    typeof value.rate !== "string" ||
    typeof value.fee !== "string" ||
    typeof value.template !== "number" ||
    !Number.isInteger(value.template) ||
    !templateIds[value.template] ||
    typeof value.step !== "number" ||
    !Number.isInteger(value.step) ||
    value.step < 0 ||
    value.step > 3
  )
    throw new Error(
      "This saved setup cannot be opened by this editor. Return to the dashboard without changing it.",
    );
  return {
    business: value.business,
    industry: value.industry,
    name: value.name,
    rate: value.rate,
    fee: value.fee,
    template: value.template,
    step: value.step,
  };
}

function Editor({
  access,
  initialDraft,
  initialSession,
  available,
}: {
  access: Access;
  initialDraft: Draft;
  initialSession?: DiscoverySessionDto;
  available: string[];
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [status, setStatus] = useState(
    initialSession
      ? "Progress saved in database"
      : "Changes will be saved to your workspace",
  );
  const [error, setError] = useState<unknown>();
  const [completing, setCompleting] = useState(false);
  const session = useRef(initialSession);
  const latest = useRef(initialDraft);
  const saved = useRef(initialSession ? JSON.stringify(initialDraft) : "");
  const edited = useRef(false);
  const blocked = useRef(false);
  const completionStarted = useRef(false);
  const mounted = useRef(true);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const base = `workspaces/${access.id}/discovery-sessions`;

  useEffect(() => {
    mounted.current = true;
    const warn = (e: BeforeUnloadEvent) => {
      if (edited.current && saved.current !== JSON.stringify(latest.current))
        e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", warn);
    };
  }, []);

  const persist = useCallback(
    (snapshot: Draft) => {
      const job = queue.current.then(async () => {
        if (blocked.current)
          throw new Error(
            "Saving is paused. Reload the saved version before continuing.",
          );
        const json = JSON.stringify(snapshot);
        // Coalesce edits queued behind an in-flight write; never save an older snapshot.
        if (json !== JSON.stringify(latest.current) || json === saved.current)
          return;
        if (mounted.current) setStatus("Saving progress…");
        const payload = {
          industryId: snapshot.industry.toLowerCase(),
          answers: { studio: { ...snapshot, version: 1, color: "#6143d9" } },
        };
        try {
          const current = session.current;
          const updated = await api<DiscoverySessionDto>(
            current ? `${base}/${current.id}` : base,
            {
              method: current ? "PATCH" : "POST",
              headers: current ? revision(current.revision) : undefined,
              body: JSON.stringify(payload),
            },
          );
          session.current = updated;
          saved.current = json;
          // Keep the exact resumable database session in the URL, never in browser storage.
          const url = new URL(location.href);
          url.searchParams.set("workspace", access.id);
          url.searchParams.set("session", updated.id);
          if (mounted.current) {
            history.replaceState(null, "", url.pathname + url.search);
            setStatus(
              json === JSON.stringify(latest.current)
                ? "Progress saved in database"
                : "Unsaved changes",
            );
          }
        } catch (e) {
          blocked.current = true;
          if (mounted.current) {
            setError(e);
            setStatus("Progress not confirmed saved");
          }
          throw e;
        }
      });
      queue.current = job.catch(() => {});
      return job;
    },
    [access.id, base],
  );

  useEffect(() => {
    if (!edited.current || blocked.current || completing) return;
    const timer = setTimeout(() => {
      void persist(draft).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [draft, persist, completing]);

  async function complete() {
    if (completionStarted.current || blocked.current) return;
    completionStarted.current = true;
    setCompleting(true);
    try {
      await persist(latest.current);
      const current = session.current;
      if (!current)
        throw new Error("Save progress before completing this draft.");
      await api<CompleteOnboardingResponseDto>(
        `${base}/${current.id}/complete`,
        {
          method: "POST",
          headers: revision(current.revision),
          body: JSON.stringify({
            templateId: templateIds[latest.current.template],
            widgetName: latest.current.name.trim(),
            widgetSlug: `tool-${current.id}`,
            legalName: latest.current.business.trim(),
            industryId: latest.current.industry.toLowerCase(),
            currency: "USD",
          }),
        },
      );
      edited.current = false;
      if (mounted.current)
        location.replace(`${workspaceLink("/", access.id)}&created=1`);
    } catch (e) {
      // A response may be lost after commit. Read the same session, never create a second widget.
      const current = session.current;
      if (current) {
        try {
          const check = await api<DiscoverySessionDto>(`${base}/${current.id}`);
          if (check.status === "completed" && check.completedWidgetId) {
            edited.current = false;
            if (mounted.current)
              location.replace(`${workspaceLink("/", access.id)}&created=1`);
            return;
          }
        } catch {
          /* Keep the original failure visible; do not retry the mutation. */
        }
      }
      blocked.current = true;
      if (mounted.current) {
        setError(e);
        setCompleting(false);
        setStatus("Draft save not confirmed");
      }
    }
  }

  return (
    <div
      onClickCapture={(e) => {
        const anchor =
          e.target instanceof Element ? e.target.closest("a") : null;
        if (anchor && completing) {
          e.preventDefault();
          return;
        }
        if (
          !anchor ||
          !edited.current ||
          saved.current === JSON.stringify(latest.current)
        )
          return;
        e.preventDefault();
        const href = anchor.href;
        void persist(latest.current)
          .then(() => {
            if (mounted.current) {
              edited.current = false;
              location.assign(href);
            }
          })
          .catch(() => {});
      }}
    >
      {error !== undefined && (
        <section className="cloud-save-error">
          <h2>Changes are still on this screen</h2>
          <p role="alert">{message(error)}</p>
          <p>
            Saving is paused to protect newer database changes. Reloading
            discards unsaved edits shown here.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              edited.current = false;
              location.reload();
            }}
          >
            Reload saved version
          </Button>
        </section>
      )}
      <SetupForm
        draft={draft}
        busy={completing || error !== undefined}
        available={available}
        status={status}
        exit={workspaceLink("/", access.id)}
        complete={() => void complete()}
        update={(change) => {
          if (blocked.current || completing) return;
          latest.current = { ...latest.current, ...change };
          edited.current = true;
          setStatus("Unsaved changes");
          setDraft(latest.current);
        }}
      />
    </div>
  );
}

type LoadedSetup = {
  draft: Draft;
  session?: DiscoverySessionDto;
  available: string[];
};
function Setup({ access }: { access: Access }) {
  const [data, setData] = useState<LoadedSetup>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (access.role === "analyst") return;
    const controller = new AbortController();
    const base = `workspaces/${access.id}`;
    async function load() {
      const query = new URLSearchParams(location.search);
      const sessionId = query.get("session");
      const [profile, catalogue, sessions] = await Promise.all([
        api<BusinessProfileDto>(`${base}/profile`, {
          signal: controller.signal,
        }),
        api<{ items: TemplateSummaryDto[] }>("templates", {
          signal: controller.signal,
        }),
        sessionId
          ? api<DiscoverySessionDto>(
              `${base}/discovery-sessions/${encodeURIComponent(sessionId)}`,
              { signal: controller.signal },
            ).then((s) => ({ items: [s] }))
          : api<{ items: DiscoverySessionDto[] }>(
              `${base}/discovery-sessions`,
              { signal: controller.signal },
            ),
      ]);
      const session = sessions.items.find(
        (s) =>
          s.status === "in_progress" &&
          Date.parse(s.expiresAt) > Date.now() &&
          record(s.answers.studio) &&
          s.answers.studio.version === 1,
      );
      if (sessionId && !session)
        throw new Error(
          "This setup is completed, expired or unavailable. Return to the dashboard to view saved tools.",
        );
      const available = catalogue.items
        .map((t) => t.id)
        .filter((id) => templateIds.includes(id));
      let draft: Draft;
      if (session) draft = storedDraft(session.answers.studio);
      else {
        const requested = query.get("template");
        if (requested && !available.includes(requested))
          throw new Error(
            "This template is unavailable in this editor. Choose another template.",
          );
        draft = {
          ...initial,
          business: profile.legalName,
          industry: profile.industryId
            ? profile.industryId[0].toUpperCase() + profile.industryId.slice(1)
            : "Other",
          template: Math.max(0, templateIds.indexOf(requested ?? available[0])),
          step: 0,
        };
      }
      if (!controller.signal.aborted) setData({ draft, session, available });
    }
    void load().catch((e) => {
      if (!controller.signal.aborted) setError(e);
    });
    return () => controller.abort();
  }, [access.id, access.role]);
  if (access.role === "analyst")
    return (
      <main className="cloud-gate">
        <h1>Editor access required</h1>
        <State
          title="Read-only workspace"
          detail="Ask a workspace owner to grant editor access to create tools."
        >
          <Link href={workspaceLink("/", access.id)}>Back to dashboard</Link>
        </State>
      </main>
    );
  if (error !== undefined)
    return (
      <main className="cloud-gate">
        <h1>Setup unavailable</h1>
        <Failure error={error} retry={() => location.reload()} />
        <Link href={workspaceLink("/", access.id)}>Back to dashboard</Link>
      </main>
    );
  if (!data)
    return (
      <main>
        <h1 className="sr-only">Loading saved setup</h1>
        <Skeleton />
      </main>
    );
  if (!data.available.length)
    return (
      <main className="cloud-gate">
        <h1>No templates available</h1>
        <Link href={workspaceLink("/", access.id)}>Back to dashboard</Link>
      </main>
    );
  return (
    <Editor
      access={access}
      initialDraft={data.draft}
      initialSession={data.session}
      available={data.available}
    />
  );
}

export default function ConnectedSetup() {
  return (
    <WorkspaceAccess>
      {(access) => <Setup key={access.id} access={access} />}
    </WorkspaceAccess>
  );
}
