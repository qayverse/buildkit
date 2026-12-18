"use client";
import {
  Button,
  ConfirmDelete,
  DataTable,
  Overlay,
  SearchPicker,
  State,
  Toast,
  Tooltip,
} from "./controls";
import { Dropdown } from "./dropdown";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Boxes,
  ChartNoAxesCombined,
  Users,
  Settings2,
  Plus,
  ArrowRight,
  Search,
  Menu,
  ChevronsUpDown,
  Check,
  Circle,
  ChevronRight,
  BookOpen,
  Sparkles,
  Building2,
  Layers,
} from "lucide-react";
import { Brand, Test, useWorkspace } from "./shared";
import { local } from "./onboarding/store";
import { rank } from "./onboarding/discovery";
import { examples, templates, type Tool } from "./model";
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
import { Insights, Feed, Notifications } from "./workspaces/insights";
export default function Dashboard() {
  const { data, error, save, fallback } = useWorkspace();
  const [progress, resumeSetup] = useState<ReturnType<typeof local>>();
  const settingUp = !!progress;
  useEffect(() => {
    function read() {
      try {
        resumeSetup(local());
      } catch {
        resumeSetup(undefined);
      }
    }
    read();
    window.addEventListener("storage", read);
    window.addEventListener("pageshow", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("pageshow", read);
    };
  }, []);
  const [section, show] = useState(0),
    [query, search] = useState(""),
    [filter, choose] = useState("All"),
    [tool, open] = useState<Tool>(),
    [message, notify] = useState(() =>
      typeof window !== "undefined" && location.search === "?created=1"
        ? "Draft saved on this device. Open it below to test it again."
        : "",
    );
  const commands = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]") &&
        commands.current
      ) {
        e.preventDefault();
        commands.current.showModal();
        commands.current.querySelector("input")?.focus();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const modal = useRef<HTMLDialogElement>(null),
    menu = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.search === "?created=1") {
      history.replaceState(null, "", "/");
    }
  }, []);
  if (!data || error) return fallback;
  const setup = progress?.setup ?? data.tools.find((t) => t.setup)?.setup;
  const suggestion = setup
    ? templates[rank(setup).find((r) => r.industryFit)?.index ?? setup.template]
    : null;
  const completed = data.tools.length
    ? 3
    : progress
      ? Number(progress.setup.step >= 2) + Number(progress.setup.step >= 4)
      : data.started
        ? Math.min(data.draft.step, 2)
        : 0;
  const items = [
    ...data.tools.filter((t) => !t.archived),
    ...(data.samples ? examples : []),
  ];
  const visible = items.filter(
    (t) =>
      t.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All" || (t.live ? "Live" : "Draft") === filter),
  );
  const activity = data.tools.map((t) => ({
    id: t.id,
    name: t.name,
    done: true,
    updated: t.savedAt ?? "",
    open: () => inspect(t),
  }));
  function navigate(i: number) {
    show(i);
    menu.current?.close();
    search("");
    choose("All");
    notify("");
    window.scrollTo(0, 0);
  }
  function inspect(t: Tool) {
    open(t);
    modal.current?.showModal();
  }
  const nav = (
    <>
      <Brand />
      <Link href="/settings">Workspace settings</Link>
      <Link href="/resources">AI, documents &amp; rates</Link>
      <a
        className="workspace"
        href="/workspaces"
        aria-label={data.business + " · Switch workspace"}
      >
        <span className="tile">
          <Building2 />
        </span>
        <b>{data.business}</b>
        <ChevronsUpDown />
      </a>
      <nav aria-label="Workspace">
        {sections.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              aria-current={section === i ? "page" : undefined}
              onClick={() => navigate(i)}
            >
              <Icon />
              {name}
              {i === 1 && <small>{items.length}</small>}
            </button>
          );
        })}
      </nav>
      <div className="bottom">
        <button onClick={() => navigate(5)}>
          <Sparkles />
          Plan & usage
        </button>
        <Link href="/onboarding">
          <BookOpen />
          Setup guide
        </Link>
        <Link className="account" href="/sign-in">
          <span className="avatar">
            {data.business.slice(0, 2).toUpperCase()}
          </span>
          <span>
            Workspace<small>Account &amp; sign-in</small>
          </span>
          <ChevronRight />
        </Link>
      </div>
    </>
  );
  const action = (
    <Link
      className="primary"
      href={
        settingUp || (!data.started && !data.tools.length)
          ? "/onboarding"
          : "/create"
      }
    >
      <Plus />
      {settingUp || data.started ? "Resume setup" : "Create tool"}
    </Link>
  );
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <aside className="rail">{nav}</aside>
      <Overlay drawer panel={menu} title="navigation">
        {nav}
      </Overlay>
      <Overlay panel={commands} title="commands">
        <h2>Quick search</h2>
        <p>Jump to a section or open a tool.</p>
        <SearchPicker
          label="Find a page or tool"
          items={[...sections, ...items.map((t) => t.name)]}
          pick={(i) => {
            commands.current?.close();
            if (i < sections.length) navigate(i);
            else inspect(items[i - sections.length]);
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
          <b>{sections[section]}</b>
          <div className="actions">
            <Tooltip
              label="Quick search (Ctrl / ⌘ K)"
              onClick={() => {
                commands.current?.showModal();
                commands.current?.querySelector("input")?.focus();
              }}
            >
              <Search />
            </Tooltip>
            <Notifications scope="device" rows={activity} />
            <button className="mode" onClick={() => navigate(5)}>
              {data.samples ? "Sample data" : "Local only"}
            </button>
            <button
              className="avatar"
              aria-label={
                data.business.slice(0, 2).toUpperCase() + " workspace settings"
              }
              onClick={() => navigate(5)}
            >
              {data.business.slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>
        <main id="main">
          <Toast message={message} dismiss={() => notify("")} />
          {section === 0 ? (
            <div className="hero">
              <h1>Welcome back!</h1>
              <p>
                {data.started
                  ? "Your setup is saved. Pick up where you left off."
                  : "Track your drafts and pick up your next task."}
              </p>
              {action}
            </div>
          ) : (
            <div className="heading">
              <h1>{sections[section]}</h1>
              {section === 1 && (
                <Link className="primary" href="/tools">
                  Manage tools
                </Link>
              )}
            </div>
          )}
          {(section === 0 || section === 2) && <Insights rows={activity} />}
          {section < 4 && (
            <div className={section === 0 ? "columns" : ""}>
              <section className="panel tools">
                <div className="heading">
                  <h2>
                    {
                      [
                        "Recent tools",
                        "All tools",
                        "Performance by tool",
                        "Leads by tool",
                      ][section]
                    }
                  </h2>
                  {section === 0 ? (
                    <button className="link" onClick={() => navigate(1)}>
                      View all <ArrowRight />
                    </button>
                  ) : null}
                </div>
                {section === 1 && (
                  <div className="filters">
                    <input
                      id="search"
                      aria-label="Search by name"
                      placeholder="Search tools…"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    <Dropdown
                      compact
                      label="Status"
                      value={filter}
                      options={["All", "Live", "Draft"]}
                      onChange={choose}
                    />
                  </div>
                )}
                <DataTable
                  key={JSON.stringify([query, filter, section])}
                  name={sections[section]}
                  rows={section === 0 ? visible.slice(0, 4) : visible}
                  rowKey={(t) => t.id}
                  columns={[
                    {
                      label: "Tool name",
                      cell: (t) => {
                        const Icon = templates[t.template].icon;
                        return (
                          <button
                            className="bk-tool"
                            onClick={() => inspect(t)}
                          >
                            <i className={"color" + (t.template % 4)}>
                              <Icon />
                            </i>
                            {t.name}
                          </button>
                        );
                      },
                    },
                    {
                      label: "Status",
                      cell: (t) => (
                        <span className={t.live ? "live" : "draft"}>
                          {t.live ? "Live" : "Draft"}
                        </span>
                      ),
                    },
                    {
                      label: "Views",
                      cell: (t) => t.views.toLocaleString("en-US"),
                    },
                    {
                      label: "Leads",
                      cell: (t) => t.leads,
                    },
                  ]}
                />
                {!visible.length &&
                  (items.length ? (
                    <State
                      title="No matching tools"
                      detail="Try a different name or status."
                    >
                      <Button variant="outline" onClick={() => navigate(1)}>
                        Clear filters
                      </Button>
                    </State>
                  ) : (
                    <State
                      title="No tools yet"
                      detail="Choose a template and test your first draft."
                    >
                      {action}
                    </State>
                  ))}
                {section > 1 && (
                  <p>
                    {data.samples
                      ? "Illustrative totals only. No customer records are connected."
                      : "Local drafts do not collect visitor data."}
                  </p>
                )}
              </section>
              {section === 0 && (
                <section className="panel guide">
                  <div className="heading">
                    <h2>Getting started</h2>
                    <small>
                      {completed}
                      /3
                    </small>
                  </div>
                  <progress
                    aria-label="Setup progress"
                    value={completed}
                    max={3}
                  />
                  {[
                    "Set up your business",
                    "Choose a template",
                    "Test & save a draft",
                  ].map((label, i) => {
                    const checked = i < completed;
                    return (
                      <Link
                        key={label}
                        href={
                          data.tools.length
                            ? "#main"
                            : data.started && !settingUp
                              ? "/create"
                              : "/onboarding"
                        }
                        onClick={(e) => {
                          if (data.tools.length) {
                            e.preventDefault();
                            if (i === 2) inspect(data.tools[0]);
                            else navigate(i === 0 ? 5 : 4);
                          } else if (
                            data.started &&
                            !settingUp &&
                            i <= data.draft.step
                          )
                            save({
                              ...data,
                              draft: { ...data.draft, step: i },
                            });
                        }}
                      >
                        {checked ? <Check /> : <Circle />}
                        {label}
                        <ChevronRight />
                      </Link>
                    );
                  })}
                  <Link
                    href={
                      settingUp || (!data.started && !data.tools.length)
                        ? "/onboarding"
                        : "/create"
                    }
                    className="secondary"
                  >
                    {data.started || settingUp
                      ? "Continue setup"
                      : data.tools.length
                        ? "Start another tool"
                        : "Start setup"}
                    <ArrowRight />
                  </Link>
                </section>
              )}
            </div>
          )}
          {section === 0 && (
            <section className="panel db-box">
              <h2>Recent activity</h2>
              <Feed
                rows={activity.slice(0, 5)}
                empty="Save a draft to see your recent activity."
              />
            </section>
          )}
          {section === 0 && suggestion && (
            <section className="panel db-box db-suggestion">
              <Sparkles />
              <h2>Recommended for you · {suggestion.title}</h2>
              <p>{suggestion.why}</p>
              <button onClick={() => navigate(4)}>
                Browse templates <ArrowRight />
              </button>
            </section>
          )}
          {section === 4 && (
            <Link className="primary" href="/library">
              Open template library
            </Link>
          )}
          {section === 4 && (
            <div className="choices">
              {templates.map((t, i) => (
                <Link
                  key={t.title}
                  href="/create"
                  onClick={(e) => {
                    if (
                      data.started ||
                      !save({
                        ...data,
                        started: true,
                        draft: { ...data.draft, template: i, step: 1 },
                      })
                    ) {
                      e.preventDefault();
                      notify(
                        "Resume your current setup before choosing another template.",
                      );
                    }
                  }}
                >
                  <t.icon />
                  <b>{t.title}</b>
                  <small>{t.why}</small>
                </Link>
              ))}
              {data.started && action}
            </div>
          )}
          {section === 5 && (
            <div className="columns">
              <form
                className="panel settings"
                onSubmit={(e) => {
                  e.preventDefault();
                  const business = String(
                    new FormData(e.currentTarget).get("business"),
                  ).trim();
                  if (
                    business &&
                    save({
                      ...data,
                      business,
                      draft: { ...data.draft, business },
                    })
                  )
                    notify("Workspace updated on this device.");
                }}
              >
                <h2>Business profile</h2>
                <label>
                  Workspace name
                  <input
                    name="business"
                    required
                    pattern={".*\\S.*"}
                    maxLength={60}
                    defaultValue={data.business}
                  />
                </label>
                <p>{data.industry} · Stored in this browser</p>
                <Button type="submit">Save changes</Button>
              </form>
              <section className="panel settings">
                <h2>Plan & usage</h2>
                <p>Local workspace · {data.tools.length} saved drafts</p>
                <p>
                  Subscription details are available only through a connected
                  billing account.
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    if (save({ ...data, samples: !data.samples }))
                      notify(
                        data.samples
                          ? "Sample tools hidden."
                          : "Sample tools visible.",
                      );
                  }}
                >
                  {data.samples ? "Hide" : "Show"} sample data
                </button>
              </section>
            </div>
          )}
        </main>
      </div>
      <Overlay panel={modal} title="preview">
        {tool && (
          <>
            <Test key={tool.id} draft={tool} />
            <p>
              {tool.live || examples.includes(tool)
                ? "Example tool"
                : "Local draft"}{" "}
              · {templates[tool.template].title}
            </p>
            {data.tools.includes(tool) && (
              <ConfirmDelete
                name={tool.name}
                onDelete={() => {
                  if (
                    save({
                      ...data,
                      tools: data.tools.filter((t) => t.id !== tool.id),
                    })
                  ) {
                    modal.current?.close();
                    notify("Draft deleted.");
                  }
                }}
              />
            )}
          </>
        )}
      </Overlay>
    </div>
  );
}
