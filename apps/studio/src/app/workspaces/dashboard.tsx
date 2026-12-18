"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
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
  Check,
  Circle,
  UserRound,
  RefreshCw,
} from "lucide-react";
import { Brand, Test } from "../shared";
import { templates } from "../model";
import { Overlay, SearchPicker } from "../controls";
import { draft, rank } from "../onboarding/discovery";
import type { Session } from "../onboarding/store";
import { Feed, Insights, Notifications } from "./insights";

const tabs = ["Overview", "My tools", "Analytics", "Activity", "Plan & usage"];
const icons = [LayoutDashboard, Layers, ChartNoAxesCombined, History, Sparkles];
export function Dashboard({
  workspace,
  name,
  sessions,
}: {
  workspace: string;
  name: string;
  sessions: Session[];
}) {
  const [section, show] = useState(0),
    [selected, view] = useState<Session>(),
    [query, filter] = useState("");
  const menu = useRef<HTMLDialogElement>(null),
    commands = useRef<HTMLDialogElement>(null),
    detail = useRef<HTMLDialogElement>(null);
  const setup = "/onboarding?workspace=" + workspace;
  const resume = (s: Session) => setup + "&session=" + s.id;
  const entries = sessions.map((s) => ({
    id: s.id,
    updated: s.updatedAt,
    name:
      s.answers.studio?.name || s.answers.studio?.business || "Business setup",
    done: s.status === "completed",
    open: () => {
      if (s.status === "in_progress") {
        location.assign(resume(s));
        return;
      }
      view(s);
      detail.current?.showModal();
    },
  }));
  const tools = entries.filter((e) => e.done);
  const pending = sessions.find((s) => s.status === "in_progress");
  const latest = (pending ?? sessions[0])?.answers.studio;
  const progress = tools.length
    ? 3
    : latest
      ? Number(latest.step >= 2) + Number(latest.step >= 4)
      : 0;
  const suggestion = latest
    ? templates[
        rank(latest).find((r) => r.industryFit)?.index ?? latest.template
      ]
    : null;
  function navigate(i: number) {
    menu.current?.close();
    show(i);
    filter("");
    window.scrollTo(0, 0);
  }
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
  const nav = (
    <>
      <Brand />
      <Link href={"/workspaces/settings?workspace=" + workspace}>Settings</Link>
      <Link href={"/billing?workspace=" + workspace}>Plans &amp; billing</Link>
      <a href="/resources">Device resources</a>
      <a href="/workspaces" className="workspace">
        <span className="tile">
          <Building2 />
        </span>
        <b>{name}</b>
        <ChevronsUpDown />
      </a>
      <nav aria-label="Workspace">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              aria-current={section === i ? "page" : undefined}
              onClick={() => navigate(i)}
            >
              <Icon />
              {t}
              {i === 1 && <small>{tools.length}</small>}
            </button>
          );
        })}
      </nav>
      <div className="bottom">
        <a href={"/workspaces/tools?workspace=" + workspace}>
          Open saved tools
        </a>
        <a href="/workspaces">All workspaces</a>
        <a href="/sign-in?step=account">
          <UserRound />
          Your account
        </a>
      </div>
    </>
  );
  const next = pending ? resume(pending) : setup;
  const action = (
    <a className="primary" href={next}>
      {pending ? <ArrowRight /> : <Plus />}
      {pending ? "Resume setup" : "Start setup"}
    </a>
  );
  return (
    <div className="shell db-shell">
      <a className="skip" href="#main">
        Skip navigation
      </a>
      <aside className="rail">{nav}</aside>
      <Overlay drawer panel={menu} title="navigation">
        {nav}
      </Overlay>
      <Overlay panel={commands} title="commands">
        <h2>Quick search</h2>
        <SearchPicker
          label="Find a page or tool"
          items={[...tabs, ...entries.map((r) => r.name)]}
          pick={(i) => {
            commands.current?.close();
            if (i < tabs.length) navigate(i);
            else entries[i - tabs.length].open();
          }}
        />
      </Overlay>
      <Overlay panel={detail} title="draft">
        {selected?.answers.studio && (
          <>
            <Test key={selected.id} draft={draft(selected.answers.studio)} />
            <p>
              Draft · {selected.answers.studio.business} ·{" "}
              {selected.answers.studio.currency}
            </p>
          </>
        )}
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
          <b>{tabs[section]}</b>
          <div className="actions">
            <button aria-label="Search workspace" onClick={search}>
              <Search />
            </button>
            <button
              aria-label="Refresh workspace"
              onClick={() => location.reload()}
            >
              <RefreshCw />
            </button>
            <Notifications scope={workspace} rows={entries} />
          </div>
        </header>
        <main id="main">
          {section === 0 ? (
            <div className="hero">
              <h1>Workspace dashboard</h1>
              <p>{name}</p>
              {action}
            </div>
          ) : (
            <div className="heading">
              <h1>{tabs[section]}</h1>
              {section === 1 && action}
            </div>
          )}
          {(section === 0 || section === 2) && (
            <Insights rows={entries} shared />
          )}
          {section === 0 && (
            <div className="db-grid">
              <div>
                <section className="panel db-box">
                  <div className="heading">
                    <h2>Recent tools</h2>
                    <button onClick={() => navigate(1)}>
                      View all <ArrowRight />
                    </button>
                  </div>
                  <Feed
                    rows={tools.slice(0, 4)}
                    empty="No drafts yet. Start by setting up your business."
                  />
                </section>
                <section className="panel db-box">
                  <div className="heading">
                    <h2>Recent activity</h2>
                    <button onClick={() => navigate(3)}>See all</button>
                  </div>
                  <Feed
                    rows={entries.slice(0, 4)}
                    empty="Your latest changes will appear here."
                  />
                </section>
              </div>
              <div>
                <section className="panel guide">
                  <div className="heading">
                    <h2>Getting started</h2>
                    <small>{progress}/3</small>
                  </div>
                  <progress
                    aria-label="Setup progress"
                    value={progress}
                    max={3}
                  />
                  {[
                    "Business details",
                    "Template selection",
                    "Test and save",
                  ].map((item, i) => (
                    <button
                      key={item}
                      onClick={() => {
                        if (tools.length) tools[0].open();
                        else location.assign(next);
                      }}
                    >
                      {i < progress ? <Check /> : <Circle />}
                      {item}
                    </button>
                  ))}
                  {pending && (
                    <a href={setup}>
                      <Plus />
                      Start another setup
                    </a>
                  )}
                </section>
                {suggestion && (
                  <section className="panel db-box db-suggestion">
                    <Sparkles />
                    <h2>Recommended for you · {suggestion.title}</h2>
                    <p>{suggestion.why}</p>
                    <a href={setup}>
                      Explore templates in setup <ArrowRight />
                    </a>
                  </section>
                )}
              </div>
            </div>
          )}
          {(section === 1 || section === 3) && (
            <section className="panel db-box">
              <label>
                Search by name
                <input
                  type="search"
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                />
              </label>
              <Feed
                rows={(section === 1 ? tools : entries).filter((r) =>
                  r.name.toLowerCase().includes(query.trim().toLowerCase()),
                )}
                empty={
                  query
                    ? "No matching results."
                    : "Start setup to see your work here."
                }
              />
              {query && (
                <button onClick={() => filter("")}>Clear filters</button>
              )}
            </section>
          )}
          {section === 4 && (
            <section className="panel db-box">
              <h2>Workspace usage</h2>
              <p>
                {tools.length} saved drafts · {entries.length - tools.length}{" "}
                unfinished setups
              </p>
              <p>
                Based on the latest 20 setups. Subscription details and billing
                limits are unavailable.
              </p>
              <a href="/sign-in?step=account">
                Your account <ArrowRight />
              </a>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
