"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Boxes,
  ChartNoAxesCombined,
  Users,
  Layers,
  Settings2,
  Plus,
  Menu,
  Check,
  Circle,
} from "lucide-react";
import {
  Button,
  DataTable,
  Field,
  Overlay,
  Skeleton,
  State,
} from "../controls";
import { Brand } from "../shared";
import { Dropdown } from "../dropdown";
import WorkspaceAccess, {
  CreateWorkspace,
  Failure,
  WorkspaceSelect,
  workspaceLink,
  type Access,
} from "./access";
import { api, message, revision, templateIds } from "./client";
import { useResource } from "./resource";
import type {
  AuthSessionDto,
  BusinessProfileDto,
  PageDto,
  SampleSimulationDto,
  TemplateSummaryDto,
  WidgetDraftDto,
  WorkspaceOverviewDto,
  WorkspaceUsageSummaryDto,
} from "./contracts";

const sections = [
  "Overview",
  "My tools",
  "Analytics",
  "Leads",
  "Templates",
  "Settings",
];
const icons = [
  LayoutDashboard,
  Boxes,
  ChartNoAxesCombined,
  Users,
  Layers,
  Settings2,
];
const canEdit = (access: Access) => access.role !== "analyst";

function Overview({ access, section }: { access: Access; section: number }) {
  const [days, setDays] = useState(30);
  const { data, error, reload } = useResource<WorkspaceOverviewDto>(
    `workspaces/${access.id}/overview?days=${days}`,
  );
  return (
    <>
      <div className="heading">
        <h2>{section === 3 ? "Lead sources" : "Performance"}</h2>
        <Dropdown
          compact
          label="Reporting period"
          value={`Last ${days} days`}
          options={["Last 30 days", "Last 7 days"]}
          onChange={(value) => setDays(value === "Last 7 days" ? 7 : 30)}
        />
      </div>
      {error !== undefined ? (
        <Failure error={error} retry={reload} />
      ) : !data ? (
        <Skeleton />
      ) : (
        <>
          <div className="metrics">
            {[
              [
                "Total views",
                data.metrics.views.current.toLocaleString(),
                data.metrics.views.changePercent,
              ],
              [
                "Leads captured",
                data.metrics.leads.current.toLocaleString(),
                data.metrics.leads.changePercent,
              ],
              [
                "Conversion rate",
                data.metrics.conversionRate.currentPercent === null
                  ? "—"
                  : `${data.metrics.conversionRate.currentPercent.toFixed(2)}%`,
                null,
              ],
            ].map(([title, value, change]) => (
              <section className="panel metric" key={String(title)}>
                <span>{title}</span>
                <strong>{value}</strong>
                <small>
                  {change === null
                    ? "No comparison available"
                    : `${change}% vs prior period`}
                </small>
              </section>
            ))}
          </div>
          <div className="columns">
            <section className="panel tools">
              <div className="heading">
                <h2>
                  {section === 3 ? "Recent tool lead sources" : "Recent tools"}
                </h2>
              </div>
              <DataTable
                name="Recent tools"
                rows={data.recentTools}
                rowKey={(tool) => tool.id}
                columns={[
                  { label: "Tool name", cell: (tool) => tool.name },
                  {
                    label: "Status",
                    cell: (tool) => (
                      <span
                        className={
                          tool.status === "published" ? "live" : "draft"
                        }
                      >
                        {tool.status}
                      </span>
                    ),
                  },
                  {
                    label: "Views",
                    cell: (tool) => tool.views.toLocaleString(),
                  },
                  {
                    label: "Leads",
                    cell: (tool) => tool.leads.toLocaleString(),
                  },
                ]}
              />
              {!data.recentTools.length && (
                <State
                  title="No tools yet"
                  detail="Create your first draft to get started."
                />
              )}
              <p>
                {data.counts.totalWidgets} tools · {data.counts.draftWidgets}{" "}
                drafts · {data.counts.publishedWidgets} published
              </p>
            </section>
            <section className="panel guide">
              <h2>Getting started</h2>
              <p>
                {data.gettingStarted.completedCount}/
                {data.gettingStarted.totalCount} completed
              </p>
              <progress
                aria-label="Setup progress"
                value={data.gettingStarted.completedCount}
                max={data.gettingStarted.totalCount}
              />
              {data.gettingStarted.steps.map((step) => (
                <p className="bk-line" key={step.id}>
                  {step.completed ? <Check /> : <Circle />}
                  {step.label}
                </p>
              ))}
              {canEdit(access) && (
                <Link
                  className="secondary"
                  href={workspaceLink("/create", access.id)}
                >
                  {data.counts.activeDiscoverySessions
                    ? "Resume setup"
                    : "Create tool"}
                </Link>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

function SavedSimulation({
  access,
  widget,
}: {
  access: Access;
  widget: WidgetDraftDto;
}) {
  const [quantity, setQuantity] = useState("100");
  const [result, setResult] = useState<SampleSimulationDto>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  return (
    <section className="test">
      <small>Customer simulation · no analytics or leads recorded</small>
      <h2>{widget.name}</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError(undefined);
          setResult(undefined);
          try {
            setResult(
              await api<SampleSimulationDto>(
                `workspaces/${access.id}/widgets/${widget.id}/simulate`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    inputs: { quantity: Number(quantity) },
                  }),
                },
              ),
            );
          } catch (e) {
            setError(e);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field
          label="Quantity"
          type="number"
          required
          min={1}
          max={999999}
          step={1}
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setResult(undefined);
          }}
        />
        <Button type="submit" disabled={busy}>
          {busy ? "Calculating…" : "Test saved draft"}
        </Button>
      </form>
      {error !== undefined && <p role="alert">{message(error)}</p>}
      {result && (
        <output aria-live="polite">
          {result.validationErrors.length
            ? result.validationErrors.map((e) => e.message).join(" ")
            : result.decisions.length
              ? result.decisions.map((d) => d.label).join(" · ")
              : new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: result.currency,
                }).format(result.total)}
        </output>
      )}
    </section>
  );
}

function WidgetLibrary({ access }: { access: Access }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<WidgetDraftDto>();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>();
  const [confirm, setConfirm] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const params = new URLSearchParams({ limit: "25" });
  if (query.trim()) params.set("q", query.trim());
  if (status !== "All") params.set("status", status.toLowerCase());
  if (cursors.length) params.set("cursor", cursors[cursors.length - 1]);
  const { data, error, reload } = useResource<PageDto<WidgetDraftDto>>(
    `workspaces/${access.id}/widgets?${params}`,
  );
  return (
    <section className="panel tools">
      <div className="heading">
        <h2>Saved tools</h2>
        <Button variant="outline" onClick={reload}>
          Refresh
        </Button>
      </div>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          setCursors([]);
          setQuery(search);
        }}
      >
        <input
          aria-label="Search by name"
          placeholder="Search tools…"
          maxLength={120}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
        <Dropdown
          compact
          label="Status"
          value={status}
          options={["All", "Draft", "Published", "Archived"]}
          onChange={(value) => {
            setCursors([]);
            setStatus(value);
          }}
        />
      </form>
      {error !== undefined ? (
        <Failure error={error} retry={reload} />
      ) : !data ? (
        <Skeleton />
      ) : (
        <>
          <DataTable
            key={params.toString()}
            name="Saved tools"
            size={25}
            rows={data.items}
            rowKey={(tool) => tool.id}
            columns={[
              {
                label: "Tool name",
                cell: (tool) => (
                  <button
                    className="bk-tool"
                    onClick={() => {
                      setSelected(tool);
                      setConfirm(false);
                      setDeleteError(undefined);
                      modal.current?.showModal();
                    }}
                  >
                    {tool.name}
                  </button>
                ),
              },
              {
                label: "Status",
                cell: (tool) => (
                  <span
                    className={tool.status === "published" ? "live" : "draft"}
                  >
                    {tool.status}
                  </span>
                ),
              },
              {
                label: "Updated",
                cell: (tool) => new Date(tool.updatedAt).toLocaleDateString(),
              },
            ]}
          />
          {!data.items.length && (
            <State
              title={
                query || status !== "All" ? "No matching tools" : "No tools yet"
              }
              detail="Saved database drafts appear here."
            />
          )}
          <div className="bk-pages">
            <Button
              variant="outline"
              disabled={!cursors.length}
              onClick={() => setCursors(cursors.slice(0, -1))}
            >
              Previous page
            </Button>
            <Button
              variant="outline"
              disabled={!data.nextCursor}
              onClick={() => {
                if (data.nextCursor) setCursors([...cursors, data.nextCursor]);
              }}
            >
              Next page
            </Button>
          </div>
        </>
      )}
      <Overlay panel={modal} title="saved tool">
        {selected && (
          <>
            <SavedSimulation
              key={selected.id}
              access={access}
              widget={selected}
            />
            <p>
              Database {selected.status} · revision {selected.revision}
            </p>
            {canEdit(access) &&
              selected.status === "draft" &&
              (confirm ? (
                <section>
                  <h2>Delete draft?</h2>
                  <p>This removes the draft from your workspace library.</p>
                  <div className="bk-line">
                    <Button
                      variant="outline"
                      disabled={deleting}
                      onClick={() => setConfirm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      disabled={deleting}
                      onClick={async () => {
                        if (deleting) return;
                        setDeleting(true);
                        setDeleteError(undefined);
                        try {
                          await api(
                            `workspaces/${access.id}/widgets/${selected.id}`,
                            {
                              method: "DELETE",
                              headers: revision(selected.revision),
                            },
                          );
                          modal.current?.close();
                          setSelected(undefined);
                          reload();
                        } catch (e) {
                          setDeleteError(e);
                        } finally {
                          setDeleting(false);
                        }
                      }}
                    >
                      {deleting ? "Deleting…" : "Delete draft"}
                    </Button>
                  </div>
                </section>
              ) : (
                <Button variant="quiet" onClick={() => setConfirm(true)}>
                  Delete draft
                </Button>
              ))}
            {deleteError !== undefined && (
              <p role="alert">{message(deleteError)}</p>
            )}
          </>
        )}
      </Overlay>
    </section>
  );
}

function TemplateLibrary({ access }: { access: Access }) {
  const { data, error, reload } = useResource<{ items: TemplateSummaryDto[] }>(
    "templates",
  );
  if (error !== undefined) return <Failure error={error} retry={reload} />;
  if (!data) return <Skeleton />;
  const supported = data.items.filter((template) =>
    templateIds.includes(template.id),
  );
  return (
    <div className="choices">
      {supported.map((template) => (
        <section key={template.id}>
          <h2>{template.title}</h2>
          <p>{template.description}</p>
          {canEdit(access) && (
            <Link
              className="secondary"
              href={`${workspaceLink("/create", access.id)}&template=${encodeURIComponent(template.id)}`}
            >
              Use template
            </Link>
          )}
        </section>
      ))}
      {!supported.length && (
        <State
          title="No templates available"
          detail="Check with your workspace administrator."
        />
      )}
    </div>
  );
}

function Settings({ access }: { access: Access }) {
  const profile = useResource<BusinessProfileDto>(
    `workspaces/${access.id}/profile`,
  );
  const usage = useResource<WorkspaceUsageSummaryDto>(
    `workspaces/${access.id}/usage`,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const usageData = usage.data;
  return (
    <div className="columns">
      {profile.error !== undefined ? (
        <Failure error={profile.error} retry={profile.reload} />
      ) : !profile.data ? (
        <Skeleton />
      ) : (
        <form
          key={profile.data.revision}
          className="panel settings"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !profile.data) return;
            const form = new FormData(e.currentTarget);
            setBusy(true);
            setSaved(false);
            setError(undefined);
            try {
              await api(`workspaces/${access.id}/profile`, {
                method: "PATCH",
                headers: revision(profile.data.revision),
                body: JSON.stringify({
                  legalName: form.get("legalName"),
                  industryId: profile.data.industryId,
                  countryCode: profile.data.countryCode,
                  timezone: profile.data.timezone,
                  profile: profile.data.profile,
                }),
              });
              setSaved(true);
              profile.reload();
            } catch (e) {
              setError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Business profile</h2>
          <Field
            name="legalName"
            label="Business name"
            defaultValue={profile.data.legalName}
            required
            maxLength={160}
            disabled={!canEdit(access) || busy}
          />
          <p>
            {profile.data.industryId ?? "No industry selected"} · Saved in
            database
          </p>
          {canEdit(access) && (
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          )}
          {error !== undefined && <p role="alert">{message(error)}</p>}
          {saved && <p role="status">Business profile saved.</p>}
        </form>
      )}
      <section className="panel settings">
        <h2>Plan &amp; usage</h2>
        {usage.error !== undefined ? (
          <Failure error={usage.error} retry={usage.reload} />
        ) : !usageData ? (
          <Skeleton />
        ) : (
          <>
            <p>{usageData.planTier}</p>
            {(["widgets", "aiCredits", "submissions"] as const).map((key) => (
              <p key={key}>
                {key}: {usageData[key].used} /{" "}
                {usageData[key].limit ?? "unlimited"}
              </p>
            ))}
          </>
        )}
        <details>
          <summary>Create another workspace</summary>
          <CreateWorkspace />
        </details>
      </section>
    </div>
  );
}

function Dashboard({
  access,
  memberships,
}: {
  access: Access;
  memberships: AuthSessionDto["memberships"];
}) {
  const [section, setSection] = useState(0);
  const menu = useRef<HTMLDialogElement>(null);
  const nav = (
    <>
      <Brand />
      <WorkspaceSelect access={access} memberships={memberships} />
      <nav aria-label="Workspace">
        {sections.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              aria-current={section === i ? "page" : undefined}
              onClick={() => {
                setSection(i);
                menu.current?.close();
              }}
            >
              <Icon />
              {name}
            </button>
          );
        })}
      </nav>
      <div className="bottom">
        <Link href="/sign-in?step=account">{access.email ?? "Account"}</Link>
      </div>
    </>
  );
  return (
    <div className="shell cloud-shell">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <aside className="rail">{nav}</aside>
      <Overlay drawer panel={menu} title="navigation">
        {nav}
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
          <b>{sections[section]}</b>
          <span className="mode">Connected</span>
        </header>
        <main id="main">
          <div className={section === 0 ? "hero" : "heading"}>
            <h1>{section === 0 ? access.name : sections[section]}</h1>
            {section === 0 && <p>Workspace data from your account.</p>}
            {canEdit(access) && section < 2 && (
              <Link
                className="primary"
                href={workspaceLink("/create", access.id)}
              >
                <Plus />
                Create tool
              </Link>
            )}
          </div>
          {[0, 2, 3].includes(section) && (
            <Overview key={section} access={access} section={section} />
          )}
          {section === 1 && <WidgetLibrary access={access} />}
          {section === 4 && <TemplateLibrary access={access} />}
          {section === 5 && <Settings access={access} />}
        </main>
      </div>
    </div>
  );
}

export default function ConnectedDashboard() {
  return (
    <WorkspaceAccess>
      {(access, memberships) => (
        <Dashboard key={access.id} access={access} memberships={memberships} />
      )}
    </WorkspaceAccess>
  );
}
