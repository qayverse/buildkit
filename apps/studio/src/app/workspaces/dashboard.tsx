"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  LayoutDashboard,
  Layers,
  ChartNoAxesCombined,
  History,
  Search,
  Menu,
  Plus,
  ChevronsUpDown,
  Sparkles,
  UserRound,
  RefreshCw,
  Users,
  Settings2,
} from "lucide-react";
import { Brand } from "../shared";
import { Button, Overlay, SearchPicker, Skeleton, State } from "../controls";
import { Dropdown } from "../dropdown";
import { api, Failure, reason, type Session } from "../onboarding/store";
import type {
  WorkspaceOverviewDto,
  WorkspaceActivityItemDto,
  WorkspaceUsageSummaryDto,
  PageDto,
} from "../../../../api/src/common/contracts";
import "./dashboard.css";
import type { Access } from "./access";
const tabs = ["Overview", "Analytics", "Activity", "Plan & usage"];
const icons = [LayoutDashboard, ChartNoAxesCombined, History, Sparkles];
function useData<T>(path: string) {
  const [state, set] = useState<{ path: string; data?: T; error?: unknown }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, "GET", undefined, undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set({ path, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) set({ path, error });
      });
    return () => controller.abort();
  }, [path, version]);
  return {
    data: state?.path === path ? state.data : undefined,
    error: state?.path === path ? state.error : undefined,
    reload: () => refresh((n) => n + 1),
  };
}
function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <State failed title="Workspace unavailable" detail={reason(error)}>
      {error instanceof Failure && error.status === 401 ? (
        <Link className="primary" href="/sign-in">
          Sign in
        </Link>
      ) : (
        <Button variant="outline" onClick={retry}>
          <RefreshCw />
          Try again
        </Button>
      )}
    </State>
  );
}
export function Dashboard({
  workspace,
  name,
  sessions,
  access,
  initialView = "Overview",
}: {
  workspace: string;
  name: string;
  sessions: Session[];
  access: Access;
  initialView?: string;
}) {
  const section = tabs.includes(initialView) ? initialView : "Overview";
  const [days, period] = useState("Last 30 days");
  const range = days === "Last 7 days" ? 7 : days === "Last 90 days" ? 90 : 30;
  const overview = useData<WorkspaceOverviewDto>(
    `/${workspace}/overview?days=${range}`,
  );
  const menu = useRef<HTMLDialogElement>(null),
    commands = useRef<HTMLDialogElement>(null);
  const setup = `/onboarding?workspace=${workspace}`;
  const pending = sessions.find((s) => s.status === "in_progress");
  const next = access.businessReady
    ? `/workspaces/tools?workspace=${workspace}&library=1`
    : pending
      ? `${setup}&session=${pending.id}`
      : setup;
  const href = (view: string) =>
    `/workspaces?workspace=${workspace}&view=${encodeURIComponent(view)}`;
  const toolsHref = `/workspaces/tools?workspace=${workspace}`;
  function search() {
    commands.current?.showModal();
    commands.current?.querySelector("input")?.focus();
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        search();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const tools = overview.data?.recentTools ?? [];
  const nav = (
    <>
      <Brand />
      <a href="/workspaces" className="workspace">
        <span className="tile">
          <Building2 />
        </span>
        <b>{name}</b>
        <ChevronsUpDown />
      </a>
      <nav aria-label="Workspace">
        {tabs.slice(0, 1).map((t) => (
          <a
            key={t}
            aria-current={section === t ? "page" : undefined}
            href={href(t)}
          >
            <LayoutDashboard />
            {t}
          </a>
        ))}
        <a href={toolsHref}>
          <Layers />
          My tools
        </a>
        {access.editTools && (
          <a href={`/workspaces/leads?workspace=${workspace}`}>
            <Users />
            Leads
          </a>
        )}
        {tabs.slice(1).map((t, index) => {
          const Icon = icons[index + 1];
          return (
            <a
              key={t}
              aria-current={section === t ? "page" : undefined}
              href={href(t)}
            >
              <Icon />
              {t}
            </a>
          );
        })}
        <a href={`/workspaces/resources?workspace=${workspace}`}>
          <Layers />
          Business resources
        </a>
        <a href={`/workspaces/settings?workspace=${workspace}`}>
          <Settings2 />
          Settings
        </a>
      </nav>
      <div className="bottom">
        <a href="/account">
          <UserRound />
          Your account
        </a>
      </div>
    </>
  );
  return (
    <div className="shell db-shell">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <aside className="rail">{nav}</aside>
      <Overlay panel={menu} title="navigation" drawer>
        {nav}
      </Overlay>
      <Overlay panel={commands} title="workspace search">
        <h2>Find a page or recent tool</h2>
        <SearchPicker
          label="Find a page or tool"
          items={[...tabs, "My tools", ...tools.map((t) => t.name)]}
          pick={(index) => {
            commands.current?.close();
            location.assign(
              index < tabs.length
                ? href(tabs[index])
                : index === tabs.length
                  ? toolsHref
                  : `/workspaces/builder?workspace=${workspace}&tool=${tools[index - tabs.length - 1].id}`,
            );
          }}
        />
      </Overlay>
      <div className="body">
        <header>
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => menu.current?.showModal()}
          >
            <Menu />
          </button>
          <b>{section}</b>
          <div className="actions">
            <button aria-label="Search workspace" onClick={search}>
              <Search />
            </button>
            <button aria-label="Refresh workspace" onClick={overview.reload}>
              <RefreshCw />
            </button>
          </div>
        </header>
        <main id="main">
          {section === "Overview" && (
            <section className="db-hero">
              <div>
                <h1>Welcome back!</h1>
                <p>Here&apos;s how your tools are performing in {name}.</p>
                {access.editTools && (
                  <a className="primary" href={next}>
                    <Plus /> Create tool
                  </a>
                )}
              </div>
            </section>
          )}
          {section !== "Overview" && (
            <div className="heading db-page-heading">
              <div>
                <h1>
                  {section === "Overview" ? "Workspace dashboard" : section}
                </h1>
                <p>{name}</p>
              </div>
              <a
                className="bk-button outline bk-danger-outline"
                href={`/workspaces/settings?workspace=${workspace}#danger-zone`}
              >
                Delete workspace
              </a>
              {access.editTools && (
                <a className="primary" href={next}>
                  <Plus />
                  {access.businessReady
                    ? "Create tool"
                    : pending
                      ? "Resume setup"
                      : "Set up workspace"}
                </a>
              )}
            </div>
          )}
          {access.editTools && access.businessReady && pending && (
            <p>
              Unfinished setup saved.{" "}
              <Link href={`${setup}&session=${pending.id}`}>Resume setup</Link>
            </p>
          )}
          {overview.error ? (
            <ErrorState error={overview.error} retry={overview.reload} />
          ) : !overview.data ? (
            <Skeleton />
          ) : (
            <>
              {(section === "Overview" || section === "Analytics") && (
                <>
                  <div className="heading">
                    <h2>Performance</h2>
                    <Dropdown
                      compact
                      label="Reporting period"
                      value={days}
                      options={["Last 7 days", "Last 30 days", "Last 90 days"]}
                      onChange={period}
                    />
                  </div>
                  <div className="db-cards db-live-cards">
                    {(
                      [
                        [
                          "Total views",
                          overview.data.metrics.views.current,
                          overview.data.metrics.views.changePercent,
                          "eye",
                        ],
                        [
                          "Leads captured",
                          overview.data.metrics.leads.current,
                          overview.data.metrics.leads.changePercent,
                          "users",
                        ],
                        [
                          "Conversion rate",
                          overview.data.metrics.conversionRate
                            .currentPercent === null
                            ? "—"
                            : `${overview.data.metrics.conversionRate.currentPercent}%`,
                          null,
                          "spark",
                        ],
                      ] as const
                    ).map(([label, value, change, icon]) => (
                      <section className="panel db-stat" key={label}>
                        <span className="db-stat-label">
                          <i
                            className={`db-stat-icon ${icon}`}
                            aria-hidden="true"
                          />
                          {label}
                        </span>
                        <strong>
                          {typeof value === "number"
                            ? value.toLocaleString("en-US")
                            : value}
                        </strong>
                        {change !== null && change !== undefined && (
                          <small
                            className={
                              change >= 0 ? "db-delta up" : "db-delta down"
                            }
                          >
                            {change >= 0 ? "↗" : "↘"} {Math.abs(change)}%{" "}
                            <span>vs prior period</span>
                          </small>
                        )}
                      </section>
                    ))}
                  </div>
                </>
              )}
              {section === "Overview" && (
                <div className="db-grid">
                  <section className="panel db-box">
                    <div className="heading">
                      <h2>Recent tools</h2>
                      <a href={toolsHref}>View all →</a>
                    </div>
                    {tools.length ? (
                      <ul className="db-live-tools">
                        {tools.map((t) => (
                          <li key={t.id}>
                            <a
                              href={`/workspaces/builder?workspace=${workspace}&tool=${t.id}`}
                            >
                              {t.name}
                            </a>
                            <span
                              className={
                                t.status === "published" ? "live" : "draft"
                              }
                            >
                              {t.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <State
                        title="No tools yet"
                        detail="Choose a template to create your first tool."
                      >
                        <a href={toolsHref + "&library=1"} className="primary">
                          Browse templates
                        </a>
                      </State>
                    )}
                  </section>
                  <section className="panel guide">
                    <div className="heading">
                      <h2>Getting started</h2>
                      <small>
                        {overview.data.gettingStarted.completedCount}/
                        {overview.data.gettingStarted.totalCount}
                      </small>
                    </div>
                    <progress
                      aria-label="Setup progress"
                      value={overview.data.gettingStarted.completedCount}
                      max={overview.data.gettingStarted.totalCount || 1}
                    />
                    <ul className="db-checklist">
                      {overview.data.gettingStarted.steps.map((s) => (
                        <li key={s.id}>
                          <span
                            aria-label={s.completed ? "Completed" : "Pending"}
                          >
                            {s.completed ? "✓" : "○"}
                          </span>
                          <a
                            href={
                              s.id === "business_profile"
                                ? `/workspaces/settings?workspace=${workspace}`
                                : s.id === "publish_widget" ||
                                    s.id === "save_draft"
                                  ? toolsHref
                                  : access.editTools
                                    ? next
                                    : toolsHref
                            }
                          >
                            {s.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              )}
              {section === "Analytics" && (
                <section
                  className="panel db-box db-analytics-summary"
                  aria-labelledby="analytics-summary-title"
                >
                  <h2 id="analytics-summary-title">Your tool portfolio</h2>
                  <p>
                    See how your workspace is growing, then explore customer
                    activity and lead performance.
                  </p>
                  <dl className="db-analytics-metrics">
                    {(
                      [
                        ["Total tools", overview.data.counts.totalWidgets],
                        ["Published", overview.data.counts.publishedWidgets],
                        ["Drafts", overview.data.counts.draftWidgets],
                        ["Archived", overview.data.counts.archivedWidgets],
                      ] as const
                    ).map(([label, count]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{count.toLocaleString()}</dd>
                      </div>
                    ))}
                  </dl>
                  <a
                    className="primary"
                    href={`/workspaces/leads?workspace=${workspace}&view=analytics`}
                  >
                    Explore customer analytics →
                  </a>
                </section>
              )}
              {section === "Activity" && <Activity workspace={workspace} />}
              {section === "Plan & usage" && (
                <Usage
                  workspace={workspace}
                  manageBilling={access.manageBilling}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function Activity({ workspace }: { workspace: string }) {
  const [cursor, paginate] = useState("");
  const activity = useData<PageDto<WorkspaceActivityItemDto>>(
    `/${workspace}/activity?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
  );
  return (
    <section className="panel db-box">
      <h2>Workspace activity</h2>
      {activity.error ? (
        <ErrorState error={activity.error} retry={activity.reload} />
      ) : !activity.data ? (
        <Skeleton />
      ) : (
        <>
          <ul className="db-live-tools">
            {activity.data.items.map((a) => (
              <li key={a.id}>
                <span>{a.summary}</span>
                <time dateTime={a.createdAt}>
                  {new Date(a.createdAt).toLocaleDateString("en-US")}
                </time>
              </li>
            ))}
          </ul>
          {!activity.data.items.length && <p>No activity yet.</p>}
          <div className="lib-actions">
            {cursor && (
              <Button variant="outline" onClick={() => paginate("")}>
                Latest activity
              </Button>
            )}
            {activity.data.nextCursor && (
              <Button
                variant="outline"
                onClick={() => paginate(activity.data?.nextCursor ?? "")}
              >
                Older activity
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
function Usage({
  workspace,
  manageBilling,
}: {
  workspace: string;
  manageBilling: boolean;
}) {
  const usage = useData<WorkspaceUsageSummaryDto>(`/${workspace}/usage`);
  return (
    <section className="panel db-box">
      <h2>Workspace usage</h2>
      {usage.error ? (
        <ErrorState error={usage.error} retry={usage.reload} />
      ) : !usage.data ? (
        <Skeleton />
      ) : (
        <>
          <p>Current plan: {usage.data.planTier}</p>
          <dl className="db-usage">
            {[
              ["Tools", usage.data.widgets],
              ["AI credits", usage.data.aiCredits],
              ["Submissions", usage.data.submissions],
            ].map(
              ([label, quota]) =>
                typeof quota !== "string" && (
                  <div key={String(label)}>
                    <dt>{String(label)}</dt>
                    <dd>
                      {quota.used.toLocaleString("en-US")} /{" "}
                      {quota.limit === null
                        ? "Unlimited"
                        : quota.limit.toLocaleString("en-US")}
                    </dd>
                  </div>
                ),
            )}
          </dl>
          {manageBilling && (
            <a href={`/billing?workspace=${workspace}`}>
              Manage plan and billing →
            </a>
          )}
        </>
      )}
    </section>
  );
}
