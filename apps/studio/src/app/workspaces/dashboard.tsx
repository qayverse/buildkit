"use client";
import { DemoBanner } from "../demo-banner";
import Link from "next/link";
import { WorkspaceActions, ActivityEntry } from "./workspace-actions";
import { useEffect, useRef, useState } from "react";
import {
  Eye,
  CalendarDays,
  ArrowRight,
  ChevronRight,
  Check,
  Circle,
  Layers3,
  ChartNoAxesCombined,
  Menu,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { WorkspaceNavigation, WorkspaceRail } from "../workspace-navigation";
import { Button, Overlay, Loader, FetchError, State } from "../controls";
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
function useData<T>(path: string, enabled = true, refreshKey = 0) {
  const [state, set] = useState<{
    path: string;
    data?: T;
    error?: unknown;
    version?: number;
    refreshKey?: number;
  }>();
  const [version, refresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api<T>(path, "GET", undefined, undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set({ path, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          set((previous) => ({
            path,
            error,
            version,
            refreshKey,
            data:
              previous?.path === path &&
              !(
                error instanceof Failure &&
                [401, 403, 404].includes(error.status)
              )
                ? previous.data
                : undefined,
          }));
      });
    return () => controller.abort();
  }, [path, version, enabled, refreshKey]);
  const failed =
    state?.path === path &&
    state.error !== undefined &&
    state.version === version &&
    state.refreshKey === refreshKey;
  return {
    refreshFailed: failed && state?.data !== undefined,
    data: state?.path === path ? state.data : undefined,
    error: failed && !state?.data ? state?.error : undefined,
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
      ) : error instanceof Failure && [403, 404].includes(error.status) ? (
        <>
          <a className="primary" href="/workspaces">
            Choose a workspace
          </a>
          <Button variant="outline" onClick={retry}>
            <RefreshCw />
            Try again
          </Button>
        </>
      ) : (
        <Button variant="outline" onClick={retry}>
          <RefreshCw />
          Try again
        </Button>
      )}
    </State>
  );
}
function PeriodTrend({
  current,
  previous,
  label,
}: {
  current: number | null;
  previous: number | null;
  label: string;
}) {
  if (current === null || previous === null)
    return <span className="db-trend-empty">Not enough data</span>;
  const max = Math.max(current, previous, 1);
  const start = 65 - (previous / max) * 48,
    end = 65 - (current / max) * 48;
  return (
    <svg
      className="db-period-trend"
      viewBox="0 0 150 80"
      role="img"
      aria-label={
        label + ": previous period " + previous + ", current period " + current
      }
    >
      <title>
        {label}: previous period {previous}, current period {current}
      </title>
      <path
        d={`M8,${start} L142,${end} L142,74 L8,74 Z`}
        fill="currentColor"
        opacity=".08"
      />
      <path
        d={`M8,${start} L142,${end}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <circle cx="8" cy={start} r="3" fill="currentColor" />
      <circle cx="142" cy={end} r="3" fill="currentColor" />
    </svg>
  );
}

export function useOverview(workspace: string | null, view: string) {
  const [days, period] = useState("Last 30 days");
  const range = days === "Last 7 days" ? 7 : days === "Last 90 days" ? 90 : 30;
  const overview = useData<WorkspaceOverviewDto>(
    `/${workspace}/overview?days=${range}`,
    !!workspace && view !== "Activity" && view !== "Plan & usage",
  );
  return { days, period, overview };
}

export function Dashboard({
  report,
  setupError,
  workspace,
  name,
  sessions,
  access,
  initialView = "Overview",
}: {
  workspace: string;
  name: string;
  sessions: Session[];
  setupError: string;
  report: ReturnType<typeof useOverview>;
  access: Access;
  initialView?: string;
}) {
  const section = tabs.includes(initialView) ? initialView : "Overview";

  const { days, period, overview } = report;
  const [refreshKey, refreshSection] = useState(0);
  const menu = useRef<HTMLDialogElement>(null);
  const setup = `/onboarding?workspace=${workspace}`;
  const pending = sessions.find((s) => s.status === "in_progress");
  const library = `/workspaces/tools?workspace=${workspace}&library=1`;
  const toolsHref = `/workspaces/tools?workspace=${workspace}`;
  const overviewData = overview.data;
  const next =
    overviewData?.counts.totalWidgets === 0
      ? pending
        ? setup + "&session=" + pending.id
        : setup
      : library + "&start=manual";
  const tools = overviewData?.recentTools ?? [];
  const nextStep = overviewData?.gettingStarted.steps.find(
    (step) => !step.completed,
  );
  function stepHref(id: string) {
    if (id === "business_profile")
      return `/workspaces/settings?workspace=${workspace}`;
    if (
      access.editTools &&
      (id === "choose_template" || (id === "save_draft" && !tools.length))
    )
      return library;
    return toolsHref;
  }
  const navigation = {
    workspace,
    name,
    count: overviewData?.counts.totalWidgets,
  };
  return (
    <div className="shell db-shell">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <WorkspaceRail {...navigation} />
      <Overlay panel={menu} title="navigation" drawer>
        <WorkspaceNavigation {...navigation} mobile />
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
          <WorkspaceActions
            workspace={workspace}
            canEdit={access.editTools}
            recent={tools}
            onRefresh={() =>
              section === "Activity" || section === "Plan & usage"
                ? refreshSection((n) => n + 1)
                : overview.reload()
            }
          />
        </header>
        <DemoBanner />
        <main id="main">
          {section === "Overview" && (
            <section className="db-hero">
              <div>
                <h1>Welcome back!</h1>
                <p>Here&apos;s how your tools are performing in {name}.</p>
                {access.editTools && overviewData && (
                  <Link className="primary" href={next}>
                    <Plus /> Create tool
                  </Link>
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
              {access.editTools && (
                <Link className="primary" href={next}>
                  <Plus />
                  Create tool
                </Link>
              )}
            </div>
          )}
          {setupError && (
            <p role="alert">Setup history unavailable. {setupError}</p>
          )}
          {access.editTools && pending && (
            <p>
              Unfinished setup saved.{" "}
              <Link href={`${setup}&session=${pending.id}`}>Resume setup</Link>
            </p>
          )}
          {section !== "Activity" &&
            section !== "Plan & usage" &&
            overview.refreshFailed && (
              <FetchError
                message="Refresh failed. Showing the previous report."
                retry={overview.reload}
              />
            )}
          {section === "Activity" ? (
            <Activity refreshKey={refreshKey} workspace={workspace} />
          ) : section === "Plan & usage" ? (
            <Usage
              refreshKey={refreshKey}
              workspace={workspace}
              manageBilling={access.manageBilling}
            />
          ) : overview.error ? (
            <ErrorState error={overview.error} retry={overview.reload} />
          ) : !overviewData ? (
            <Loader label="Loading performance" />
          ) : (
            <>
              {(section === "Overview" || section === "Analytics") && (
                <>
                  <div className="heading">
                    <h2>Performance</h2>
                    <Dropdown
                      compact
                      label="Reporting period"
                      icon={CalendarDays}
                      value={days}
                      options={["Last 30 days", "Last 7 days", "Last 90 days"]}
                      onChange={period}
                    />
                  </div>
                  <div className="db-cards db-live-cards">
                    {(
                      [
                        [
                          "Total views",
                          overviewData.metrics.views.current,
                          overviewData.metrics.views.changePercent,
                          "eye",
                        ],
                        [
                          "Leads captured",
                          overviewData.metrics.leads.current,
                          overviewData.metrics.leads.changePercent,
                          "users",
                        ],
                        [
                          "Submissions per view",
                          overviewData.metrics.conversionRate.currentPercent ===
                          null
                            ? "—"
                            : `${overviewData.metrics.conversionRate.currentPercent}%`,
                          null,
                          "spark",
                        ],
                      ] as const
                    ).map(([label, value, change, icon]) => (
                      <section
                        className={`panel db-stat db-stat-${icon}`}
                        key={label}
                      >
                        <span className="db-stat-label">
                          <span
                            className={`db-stat-icon db-icon-${icon}`}
                            aria-hidden="true"
                          >
                            {icon === "eye" ? (
                              <Eye />
                            ) : icon === "users" ? (
                              <Users />
                            ) : (
                              <ChartNoAxesCombined />
                            )}
                          </span>
                          {label}
                        </span>
                        <strong>
                          {typeof value === "number"
                            ? value.toLocaleString("en-US")
                            : value}
                        </strong>
                        <div className="db-trend-wrap">
                          <PeriodTrend
                            label={label}
                            current={
                              icon === "eye"
                                ? overviewData.metrics.views.current
                                : icon === "users"
                                  ? overviewData.metrics.leads.current
                                  : overviewData.metrics.conversionRate
                                      .currentPercent
                            }
                            previous={
                              icon === "eye"
                                ? overviewData.metrics.views.previous
                                : icon === "users"
                                  ? overviewData.metrics.leads.previous
                                  : overviewData.metrics.conversionRate
                                      .previousPercent
                            }
                          />
                          <small>Previous → current</small>
                        </div>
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
                  <section className="panel db-box db-recent-panel">
                    <div className="heading">
                      <h2>Recent tools</h2>
                      <Link href={toolsHref}>
                        View all <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                    {tools.length ? (
                      <div className="db-tools-scroll">
                        <table className="db-tools-table">
                          <caption className="sr-only">
                            Recent tools with recorded views and leads
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Tool name</th>
                              <th scope="col">Status</th>
                              <th scope="col">Views</th>
                              <th scope="col">Leads</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tools.map((t, index) => (
                              <tr key={t.id}>
                                <td>
                                  <Link
                                    href={`/workspaces/builder?workspace=${workspace}&tool=${t.id}`}
                                  >
                                    <span
                                      className={`db-tool-icon db-tool-tone-${index % 4}`}
                                    >
                                      <Layers3 aria-hidden="true" />
                                    </span>
                                    {t.name}
                                  </Link>
                                </td>
                                <td>
                                  <span
                                    className={`db-status db-status-${t.status}`}
                                  >
                                    {t.status === "published"
                                      ? "Live"
                                      : t.status === "draft"
                                        ? "Draft"
                                        : t.status}
                                  </span>
                                </td>
                                <td>{t.views.toLocaleString()}</td>
                                <td>{t.leads.toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <State
                        title="No tools yet"
                        detail="Choose a template to create your first tool."
                      >
                        <Link
                          href={toolsHref + "&library=1"}
                          className="primary"
                        >
                          Browse templates
                        </Link>
                      </State>
                    )}
                  </section>
                  <section className="panel guide db-setup-panel">
                    <div className="heading">
                      <h2>Getting started</h2>
                      <small className="db-step-count">
                        {overviewData.gettingStarted.completedCount} of{" "}
                        {overviewData.gettingStarted.totalCount} done
                      </small>
                    </div>
                    <progress
                      aria-label="Setup progress"
                      value={overviewData.gettingStarted.completedCount}
                      max={overviewData.gettingStarted.totalCount || 1}
                    />
                    <ul className="db-checklist">
                      {overviewData.gettingStarted.steps.map((s) => (
                        <li key={s.id}>
                          <Link
                            href={stepHref(s.id)}
                            aria-current={s === nextStep ? "step" : undefined}
                          >
                            <span
                              className="db-step-icon"
                              data-done={s.completed}
                              role="img"
                              aria-label={s.completed ? "Completed" : "Pending"}
                            >
                              {s.completed ? (
                                <Check size={14} strokeWidth={3} />
                              ) : (
                                <Circle size={19} />
                              )}
                            </span>
                            {s.label}
                            <ChevronRight size={16} aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <Link
                      className="db-setup-action"
                      href={nextStep ? stepHref(nextStep.id) : toolsHref}
                    >
                      {nextStep ? "Continue setup" : "Explore your tools"}
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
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
                        ["Total tools", overviewData.counts.totalWidgets],
                        ["Published", overviewData.counts.publishedWidgets],
                        ["Drafts", overviewData.counts.draftWidgets],
                        ["Archived", overviewData.counts.archivedWidgets],
                      ] as const
                    ).map(([label, count]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{count.toLocaleString()}</dd>
                      </div>
                    ))}
                  </dl>
                  <Link
                    className="primary"
                    href={`/workspaces/leads?workspace=${workspace}&view=analytics`}
                  >
                    Explore customer analytics →
                  </Link>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function Activity({
  workspace,
  refreshKey,
}: {
  workspace: string;
  refreshKey: number;
}) {
  const [pages, paginate] = useState([""]);
  const [size, setSize] = useState("10");
  const cursor = pages.at(-1);
  const activity = useData<PageDto<WorkspaceActivityItemDto>>(
    "/" +
      workspace +
      "/activity?limit=" +
      size +
      (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
    true,
    refreshKey,
  );
  const next = activity.data?.nextCursor;
  const start = (pages.length - 1) * Number(size);
  return (
    <section className="panel activity-log" aria-label="Workspace activity">
      <div className="activity-controls">
        <div>
          <h2>Workspace activity</h2>
          <p>Latest changes first · Times in your local time zone</p>
        </div>
        <Dropdown
          compact
          label="Events per page"
          value={size}
          options={["10", "20", "50"].map((value) => ({
            value,
            label: value + " per page",
          }))}
          onChange={(value) => {
            setSize(value);
            paginate([""]);
          }}
        />
      </div>
      {activity.refreshFailed && (
        <FetchError
          message="Refresh failed. Showing the previous activity."
          retry={activity.reload}
        />
      )}
      {activity.error ? (
        <ErrorState error={activity.error} retry={activity.reload} />
      ) : !activity.data ? (
        <Loader label="Loading activity" />
      ) : !activity.data.items.length ? (
        <p className="activity-empty">No activity on this page.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Activity</th>
              <th>Category</th>
              <th>Date &amp; time</th>
            </tr>
          </thead>
          <tbody>
            {activity.data.items.map((event) => (
              <ActivityEntry key={event.id} event={event} />
            ))}
          </tbody>
        </table>
      )}
      <div className="activity-controls activity-footer">
        <span role="status">
          Page {pages.length}
          {activity.data?.items.length
            ? " · Events " +
              (start + 1) +
              "–" +
              (start + activity.data.items.length)
            : ""}
        </span>
        <div>
          {pages.length > 2 && (
            <Button variant="quiet" onClick={() => paginate([""])}>
              First
            </Button>
          )}
          <Button
            variant="outline"
            disabled={pages.length === 1}
            onClick={() => paginate((p) => p.slice(0, -1))}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={!next}
            onClick={() => {
              if (next) paginate([...pages, next]);
            }}
          >
            Next
          </Button>
        </div>
      </div>
    </section>
  );
}
function Usage({
  refreshKey,
  workspace,
  manageBilling,
}: {
  workspace: string;
  refreshKey: number;
  manageBilling: boolean;
}) {
  const usage = useData<WorkspaceUsageSummaryDto>(
    `/${workspace}/usage`,
    true,
    refreshKey,
  );
  return (
    <section className="panel db-box">
      <h2>Workspace usage</h2>
      {usage.refreshFailed && (
        <FetchError
          message="Refresh failed. Showing previous usage."
          retry={usage.reload}
        />
      )}
      {usage.error ? (
        <ErrorState error={usage.error} retry={usage.reload} />
      ) : !usage.data ? (
        <Loader label="Loading usage" />
      ) : (
        <>
          <p>{usage.data.demo ? "Free demo access" : "Current plan: " + usage.data.planTier}</p>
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
            <Link href={`/billing?workspace=${workspace}`}>
              Manage plan and billing →
            </Link>
          )}
        </>
      )}
    </section>
  );
}
