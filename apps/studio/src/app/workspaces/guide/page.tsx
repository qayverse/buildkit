"use client";
import Link from "next/link";
import Image from "next/image";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ArrowLeft,
  Building2,
  Blocks,
  SlidersHorizontal,
  Globe2,
  Inbox,
  ChartNoAxesCombined,
  Users,
  Plug,
  CreditCard,
  Search,
  X,
  BookOpen,
  Lightbulb,
  CheckCircle2,
} from "lucide-react";
import { api, isId, reason } from "../../onboarding/store";
import { Loader, FetchError } from "../../controls";
import { WorkspaceAccess, type Access } from "../access";
import { useWorkspaceRefresh } from "../refresh";
import { articles, canOpen, type Article } from "./articles";
import "./guide.css";

const icons = [
  Building2,
  Blocks,
  SlidersHorizontal,
  Globe2,
  Inbox,
  ChartNoAxesCombined,
  Users,
  Plug,
  CreditCard,
];
function href(id: string, slug?: string) {
  const query = new URLSearchParams();
  if (id) query.set("workspace", id);
  if (slug) query.set("article", slug);
  return "/workspaces/guide?" + query;
}
export default function GuidePage() {
  return (
    <Suspense fallback={<Loader label="Opening guide" />}>
      <Guide />
    </Suspense>
  );
}
function Guide() {
  const params = useSearchParams(),
    id = params.get("workspace") ?? "",
    slug = params.get("article") ?? "";
  const article = articles.find((a) => a.slug === slug);
  const [refresh, setRefresh] = useState(0);
  useWorkspaceRefresh(() => setRefresh((n) => n + 1));
  if (!isId(id))
    return (
      <main className="manual">
        <h1>Choose a workspace</h1>
        <p>
          {id ? "That workspace address is invalid. " : ""}Select a workspace to
          open the product guide.
        </p>
        <Picker key={refresh} workspace="" article={article} />
      </main>
    );
  return (
    <WorkspaceAccess key={id + refresh}>
      {(access) => (
        <main className="manual">
          {article ? (
            <Reader
              key={slug}
              article={article}
              workspace={id}
              access={access}
            />
          ) : (
            <Index workspace={id} missing={!!slug} />
          )}
        </main>
      )}
    </WorkspaceAccess>
  );
}

function Index({
  workspace,
  missing,
}: {
  workspace: string;
  missing: boolean;
}) {
  const [search, setSearch] = useState(""),
    input = useRef<HTMLInputElement>(null);
  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = articles.filter((a) =>
    terms.every((t) =>
      [a.title, a.goal, a.result, a.role, a.help, ...a.steps]
        .join(" ")
        .toLowerCase()
        .includes(t),
    ),
  );
  function reset() {
    setSearch("");
    input.current?.focus();
  }
  return (
    <>
      {missing && (
        <p role="alert">This article is unavailable. Choose a topic below.</p>
      )}
      <header className="manual-hero">
        <strong>
          <BookOpen size={18} /> Studio handbook
        </strong>
        <h1>How can we help?</h1>
        <div className="manual-search">
          <Search size={20} />
          <input
            type="search"
            ref={input}
            value={search}
            aria-label="Search product guide"
            placeholder="Search topics, like publishing or leads"
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") reset();
            }}
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={reset}>
              <X size={18} />
            </button>
          )}
        </div>
      </header>
      <div className="manual-heading">
        <h2>{search ? "Search results" : "Explore topics"}</h2>
        <span role="status">
          {matches.length} {matches.length === 1 ? "article" : "articles"}
        </span>
      </div>
      <div className="manual-grid">
        {matches.map((a) => {
          const i = articles.indexOf(a),
            Icon = icons[i] ?? BookOpen;
          return (
            <Link
              key={a.slug}
              href={href(workspace, a.slug)}
              className="manual-topic"
              data-group={Math.floor(i / 3)}
            >
              <span>
                <i>
                  <Icon size={22} />
                </i>
                <ArrowRight size={18} />
              </span>
              <h3>{a.title}</h3>
              <p>{a.goal}</p>
            </Link>
          );
        })}
      </div>
      {!matches.length && (
        <div className="manual-box">
          <h3>No matching articles</h3>
          <p>Try a shorter phrase or browse all topics.</p>
          <button onClick={reset}>Clear search</button>
        </div>
      )}
    </>
  );
}

type Entry = { id: string; name: string; status: string; workspaceId?: string };
function Picker({
  workspace,
  article,
}: {
  workspace: string;
  article?: Article;
}) {
  const [pages, page] = useState([""]),
    [retry, again] = useState(0);
  const [data, setData] = useState<{
      items: Entry[];
      nextCursor: string | null;
    }>(),
    [error, warn] = useState("");
  const cursor = pages.at(-1) ?? "";
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "6" });
    if (cursor) params.set("cursor", cursor);
    if (workspace) params.set("sort", "name_asc");

    api<{ items: Entry[]; nextCursor: string | null }>(
      (workspace ? "/" + workspace + "/widgets" : "") + "?" + params,
      "GET",
      undefined,
      undefined,
      controller.signal,
    )
      .then((value) => {
        if (controller.signal.aborted) return;
        setData({
          ...value,
          items: value.items.filter(
            (item) =>
              isId(item.id) &&
              (workspace
                ? item.workspaceId === workspace &&
                  ["draft", "published"].includes(item.status)
                : item.status === "active"),
          ),
        });
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(reason(e));
      });
    return () => controller.abort();
  }, [workspace, cursor, retry]);
  if (error)
    return (
      <FetchError
        message={error}
        retry={() => {
          warn("");
          again((n) => n + 1);
        }}
      />
    );
  if (!data)
    return (
      <Loader label={workspace ? "Loading tools" : "Loading workspaces"} />
    );
  function paginate(stack: string[]) {
    setData(undefined);
    page(stack);
  }
  const next = data.nextCursor;
  return (
    <div className="manual-pick">
      {workspace && <strong>Choose a tool</strong>}
      {data.items.map((item) => (
        <Link
          key={item.id}
          href={
            workspace
              ? article?.route + "?workspace=" + workspace + "&tool=" + item.id
              : href(item.id, article?.slug)
          }
        >
          {item.name} <ArrowRight size={16} />
        </Link>
      ))}
      {!data.items.length && (
        <>
          <p>
            {workspace
              ? "No editable tools on this page."
              : "No active workspaces on this page."}
          </p>
          <Link
            href={
              workspace
                ? "/workspaces/tools?workspace=" + workspace
                : "/workspaces"
            }
          >
            {workspace ? "Open My tools" : "Open workspaces"}
          </Link>
        </>
      )}
      {(next || pages.length > 1) && (
        <nav aria-label="Picker pages">
          <button
            disabled={pages.length === 1}
            onClick={() => paginate(pages.slice(0, -1))}
          >
            Previous
          </button>
          <button
            disabled={!next}
            onClick={() => next && paginate([...pages, next])}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
function Reader({
  article: a,
  workspace,
  access,
}: {
  article: Article;
  workspace: string;
  access: Access;
}) {
  const index = articles.indexOf(a),
    next = articles[index + 1],
    prev = articles[index - 1];
  const [path, options] = a.route.split("?");
  const query = new URLSearchParams(options);
  query.set("workspace", workspace);
  const target =
    a.slug === "choose-workspace" ? "/workspaces" : path + "?" + query;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <nav className="manual-heading">
        <Link href={href(workspace)}>
          <ArrowLeft size={16} /> All topics
        </Link>
        <span>
          Article {index + 1} of {articles.length}
        </span>
      </nav>
      <div className="manual-reader">
        <article className="manual-box">
          <h1 ref={heading} tabIndex={-1}>
            {a.title}
          </h1>
          <p>{a.goal}</p>
          <small>{a.role}</small>
          <p className="manual-outcome">
            <CheckCircle2 size={18} />
            {a.result}
          </p>
          <ol>
            {a.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <figure>
            <a
              href={"/guide/" + a.slug + ".png"}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Image
                src={"/guide/" + a.slug + ".png"}
                width={index === 0 ? 1360 : 1112}
                height={index === 8 ? 432 : 590}
                alt={a.alt}
                loading="eager"
                unoptimized
              />
            </a>
            <figcaption>
              Example workspace · Open image in a new tab for a closer look
            </figcaption>
          </figure>
          <aside>
            <strong>
              <Lightbulb size={18} /> If you get stuck
            </strong>
            <p>{a.help}</p>
          </aside>
        </article>
        <aside className="manual-box manual-action">
          <h2>In your workspace</h2>
          {canOpen(a, access) ? (
            a.tool ? (
              <Picker article={a} workspace={workspace} />
            ) : (
              <Link className="manual-primary" href={target}>
                {a.action}
                <ArrowRight size={16} />
              </Link>
            )
          ) : (
            <p>
              Ask an owner for help with this action. Your current role is{" "}
              {access.role}.
            </p>
          )}
          {a.slug === "plans-settings" && (
            <Link
              href={
                "/workspaces/settings?workspace=" +
                workspace +
                "&tab=preferences"
              }
            >
              Open preferences
            </Link>
          )}
          <Link href={href("", a.slug)}>Switch workspace</Link>
        </aside>
      </div>
      <nav className="manual-heading" aria-label="Adjacent articles">
        {prev && (
          <Link href={href(workspace, prev.slug)}>
            <ArrowLeft size={16} />
            {prev.title}
          </Link>
        )}
        {next && (
          <Link href={href(workspace, next.slug)}>
            {next.title}
            <ArrowRight size={16} />
          </Link>
        )}
      </nav>
    </>
  );
}
