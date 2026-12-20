"use client";
import { toggleTheme } from "../account-preferences";
import { confirmEditorExit } from "./builder/unsaved";
import { personalSettings } from "../workspace-route";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Moon,
  Sun,
  Search,
  RefreshCw,
  Layers3,
  Users,
  Settings2,
  History,
  ArrowUpRight,
  LayoutGrid,
  FileText,
} from "lucide-react";
import { Button, Overlay, SearchPicker, Skeleton } from "../controls";
import { api, reason } from "../onboarding/store";
import type {
  WorkspaceActivityItemDto as EventItem,
  WorkspaceSearchResultDto,
  PageDto,
} from "../../../../api/src/common/contracts";

function category(action: string) {
  switch (action.split(".")[0]) {
    case "lead":
      return { name: "Leads", Icon: Users };
    case "widget":
    case "tool":
      return { name: "Tools", Icon: Layers3 };
    case "notification":
    case "notifications":
      return { name: "Notifications", Icon: Bell };
    case "team":
      return { name: "Team", Icon: Users };
    case "billing":
      return { name: "Billing", Icon: FileText };
    case "profile":
    case "settings":
      return { name: "Settings", Icon: Settings2 };
    default:
      return { name: "Workspace", Icon: History };
  }
}
export function ActivityEntry({
  event,
  compact = false,
}: {
  event: EventItem;
  compact?: boolean;
}) {
  const { name, Icon } = category(event.action);
  const date = new Date(event.createdAt);
  const icon = (
    <span className="event-icon" data-kind={name}>
      <Icon aria-hidden size={17} />
    </span>
  );
  const time = (
    <time dateTime={event.createdAt} title={date.toLocaleString()}>
      {date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}{" "}
      <small>
        {date.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        })}
      </small>
    </time>
  );
  if (compact)
    return (
      <li>
        {icon}
        <div>
          {event.summary}
          {time}
        </div>
      </li>
    );
  return (
    <tr>
      <td>
        <div className="event-summary">
          {icon}
          <span>{event.summary}</span>
        </div>
      </td>
      <td>
        <span className="event-kind">{name}</span>
      </td>
      <td>{time}</td>
    </tr>
  );
}
function Notifications({
  workspace,
  canEdit,
  close,
}: {
  workspace: string;
  canEdit: boolean;
  close: () => void;
}) {
  const [items, set] = useState<EventItem[]>(),
    [error, warn] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    api<PageDto<EventItem>>(
      "/" + workspace + "/activity?limit=5",
      "GET",
      undefined,
      undefined,
      request.signal,
    )
      .then((page) => {
        if (!request.signal.aborted) set(page.items);
      })
      .catch((e) => {
        if (!request.signal.aborted) warn(reason(e));
      });
    return () => request.abort();
  }, [workspace, attempt]);
  return (
    <>
      <h2>Notifications</h2>
      <p>Latest workspace activity</p>
      {error ? (
        <div role="alert">
          {error}{" "}
          <Button
            variant="outline"
            onClick={() => {
              warn("");
              retry((n) => n + 1);
            }}
          >
            Retry
          </Button>
        </div>
      ) : !items ? (
        <Skeleton />
      ) : items.length ? (
        <ul>
          {items.map((event) => (
            <ActivityEntry key={event.id} event={event} compact />
          ))}
        </ul>
      ) : (
        <p>No activity yet.</p>
      )}
      <div className="notice-links">
        <Link
          onClick={close}
          href={"/workspaces?workspace=" + workspace + "&view=Activity"}
        >
          View all activity →
        </Link>
        {canEdit && (
          <Link
            onClick={close}
            href={
              "/workspaces/leads?workspace=" + workspace + "&view=notifications"
            }
          >
            Email settings
          </Link>
        )}
      </div>
    </>
  );
}
type Props = {
  workspace: string;
  canEdit: boolean;
  recent: { id: string; name: string }[];
  onRefresh: () => void;
};
export function WorkspaceActions({
  workspace,
  canEdit,
  recent,
  onRefresh,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [panel, open] = useState<"search" | "notifications">();
  const [query, change] = useState(""),
    [data, set] = useState<WorkspaceSearchResultDto>(),
    [error, warn] = useState("");
  const term = query.trim();
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open("search");
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (!panel) return;
    dialog.current?.showModal();
    if (panel === "search") dialog.current?.querySelector("input")?.focus();
  }, [panel]);
  useEffect(() => {
    if (!workspace || !term || panel !== "search") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<WorkspaceSearchResultDto>(
        "/" + workspace + "/search?limit=4&q=" + encodeURIComponent(term),
        "GET",
        undefined,
        undefined,
        controller.signal,
      )
        .then((value) => {
          if (!controller.signal.aborted) set(value);
        })
        .catch((e) => {
          if (!controller.signal.aborted) warn(reason(e));
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, workspace, panel]);
  const root = "/workspaces?workspace=" + workspace;
  const tools = "/workspaces/tools?workspace=" + workspace;
  const pages = !workspace
    ? [
        ["Choose a workspace", "/workspaces"],
        ["Product guide", "/workspaces/guide"],
        ["Your account", personalSettings("")],
      ]
    : [
        ["Overview", root],
        ["Product guide", "/workspaces/guide?workspace=" + workspace],
        ["Your account", personalSettings(workspace)],
        ["My tools", tools],
        ["Template library", tools + "&library=1"],
        ["Analytics", root + "&view=Analytics"],
        ["Activity", root + "&view=Activity"],
        ["Leads", "/workspaces/leads?workspace=" + workspace],
        ["Settings", "/workspaces/settings?workspace=" + workspace],
        ["Plan & usage", "/billing?workspace=" + workspace],
        ["Business resources", "/workspaces/resources?workspace=" + workspace],
      ];
  const results = [
    ...pages
      .filter(([label]) => label.toLowerCase().includes(term.toLowerCase()))
      .map(([label, url]) => ({ label, url, kind: "Page", Icon: LayoutGrid })),
    ...(term ? (data?.tools ?? []) : recent.slice(0, 3)).map((t) => ({
      label: t.name,
      url: "/workspaces/builder?workspace=" + workspace + "&tool=" + t.id,
      kind: term ? "Tool" : "Recent",
      Icon: Layers3,
    })),
    ...(data?.templates ?? []).map((t) => ({
      label: t.title,
      url: tools + "&library=1&q=" + encodeURIComponent(t.title),
      kind: "Template",
      Icon: FileText,
    })),
    ...(canEdit ? (data?.leads ?? []) : []).map((l) => ({
      label: l.name,
      url: "/workspaces/leads?workspace=" + workspace + "&lead=" + l.id,
      kind: "Lead",
      Icon: Users,
    })),
  ];
  const waiting = !!workspace && !!term && !data && !error;
  return (
    <>
      <div className="actions workspace-actions">
        <button
          className="workspace-search"
          aria-label="Search workspace"
          aria-haspopup="dialog"
          onClick={() => open("search")}
        >
          <Search />
          <span>Search workspace</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => window.dispatchEvent(new Event(toggleTheme))}
        >
          <span className="to-dark" title="Switch to dark mode">
            <Moon aria-hidden="true" />
            <span className="sr-only">Switch to dark mode</span>
          </span>
          <span className="to-light" title="Switch to light mode">
            <Sun aria-hidden="true" />
            <span className="sr-only">Switch to light mode</span>
          </span>
        </button>
        <button
          title="Refresh workspace"
          aria-label="Refresh workspace"
          onClick={onRefresh}
        >
          <RefreshCw />
        </button>
        <button
          title="Notifications"
          aria-haspopup="dialog"
          aria-label="Notifications"
          onClick={() => open("notifications")}
        >
          <Bell />
        </button>
      </div>
      <Overlay
        panel={dialog}
        className={
          panel === "notifications" ? "workspace-notices" : "workspace-finder"
        }
        title={panel === "notifications" ? "Notifications" : "workspace search"}
        onClose={() => {
          open(undefined);
          change("");
          set(undefined);
          warn("");
        }}
      >
        {panel === "notifications" && !workspace && (
          <>
            <h2>Notifications</h2>
            <Link href="/workspaces" onClick={() => dialog.current?.close()}>
              Choose a workspace to view activity →
            </Link>
          </>
        )}
        {panel === "notifications" && workspace && (
          <Notifications
            workspace={workspace}
            canEdit={canEdit}
            close={() => dialog.current?.close()}
          />
        )}
        {panel === "search" && (
          <>
            <h2>Search workspace</h2>
            <SearchPicker
              label={
                canEdit
                  ? "Search pages, tools, templates or leads"
                  : "Search pages, tools or templates"
              }
              items={results.map((r) => r.label)}
              onQuery={(q) => {
                change(q);
                if (q.trim() !== term) {
                  set(undefined);
                  warn("");
                }
              }}
              emptyMessage={
                waiting
                  ? "Searching…"
                  : error || "No matches. Try another name."
              }
              renderItem={(i) => {
                const { Icon, label, kind } = results[i];
                return (
                  <>
                    <Icon size={17} />
                    <span>{label}</span>
                    <small>{kind}</small>
                    <ArrowUpRight size={14} />
                  </>
                );
              }}
              pick={(i) => {
                if (!confirmEditorExit()) return;
                dialog.current?.close();
                router.push(results[i].url);
              }}
            />
            <small role="status">
              {results.length && (waiting || error)
                ? error || "Searching…"
                : "↑ ↓ Navigate · Enter to open · Esc to close"}
            </small>
          </>
        )}
      </Overlay>
    </>
  );
}
