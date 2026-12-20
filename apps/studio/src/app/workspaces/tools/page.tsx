"use client";
import { useWorkspaceRefresh } from "../refresh";
import { useFeedback } from "../../feedback";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Share2, Settings2, ListChecks, Archive } from "lucide-react";
import { Layers3, Plus, Play, ArrowUpRight } from "lucide-react";
import { Button, Loader, Overlay } from "../../controls";
import { Dropdown } from "../../dropdown";
import { api, isId, reason } from "../../onboarding/store";
import { loadAccess } from "../access";
import { ToolActions } from "./tool-actions";
import { Lifecycle } from "./lifecycle";
import { Catalogue } from "./catalogue";
import "../../library/library.css";

type Widget = {
  id: string;
  workspaceId: string;
  name: string;
  status: string;
  revision: number;
  config: {
    fields?: {
      id: string;
      label: string;
      type: string;
      defaultValue?: unknown;
    }[];
  };
};
export default function ConnectedTools() {
  return (
    <Suspense fallback={null}>
      <ScopedTools />
    </Suspense>
  );
}
function ScopedTools() {
  const params = useSearchParams();
  return (
    <ToolsView
      key={
        params.get("workspace") +
        ":" +
        params.has("library") +
        ":" +
        params.get("start") +
        ":" +
        (params.get("q") ?? "")
      }
    />
  );
}
function ToolsView() {
  const router = useRouter();
  const chooser = useRef<HTMLDialogElement>(null);
  const permissionsRef = useRef<Awaited<ReturnType<typeof loadAccess>> | null>(
    null,
  );
  const [selectingTools, setSelectingTools] = useState(false);
  const { notify, confirm } = useFeedback();
  function toolChanged(message: string) {
    notify(message);
    check({});
    paginate([""]);
    reload((value) => value + 1);
    testPanel.current?.close();
  }
  function openTool(item: Widget) {
    choose(item);
    const url = new URL(location.href);
    url.searchParams.set("tool", item.id);
    history.replaceState(null, "", url);
  }
  const selecting = useRef(false);
  const testPanel = useRef<HTMLDialogElement>(null);

  const [canPublish, allowPublish] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const lastSearch = useRef("");
  const [editable, allowEdit] = useState(false);
  const [workspace, setWorkspace] = useState("");
  const [items, setItems] = useState<Widget[]>();
  const [error, warn] = useState("");
  const [query, search] = useState("");
  const [status, filter] = useState("All");
  const [sort, order] = useState("Recently updated");
  const [cursors, paginate] = useState<string[]>([""]);
  const [next, setNext] = useState<string | null>(null);
  const [selected, choose] = useState<Widget>();
  const [busy, wait] = useState(false);
  const [view, setView] = useState("Grid");
  const [checked, check] = useState<Record<string, Widget>>({});
  const [report, reportBulk] = useState("");
  const [refresh, reload] = useState(0),
    [catalogue, openCatalogue] = useState(false);
  useEffect(() => {
    if (selected && !testPanel.current?.open) testPanel.current?.showModal();
    if (!selected) testPanel.current?.close();
  }, [selected]);
  useEffect(() => {
    let active = true;
    const id = new URLSearchParams(location.search).get("workspace") || "";
    const controller = new AbortController();
    const typing = query.trim() !== lastSearch.current;
    const timer = setTimeout(
      async () => {
        setFiltering(true);
        lastSearch.current = query.trim();
        if (!isId(id)) {
          setFiltering(false);
          warn("Choose a workspace from the workspace directory.");
          return;
        }
        try {
          if (new URLSearchParams(location.search).has("library")) {
            const access = await loadAccess(id, controller.signal);
            if (active) {
              allowEdit(access.editTools);
              openCatalogue(true);
              setWorkspace(id);
            }
            return;
          }
          const parameters = new URLSearchParams({
            limit: "6",
            sort:
              sort === "Name A–Z"
                ? "name_asc"
                : sort === "Oldest updated"
                  ? "updated_asc"
                  : "updated_desc",
          });
          if (query.trim()) parameters.set("q", query.trim());
          if (status !== "All") parameters.set("status", status.toLowerCase());
          if (cursors.at(-1)) parameters.set("cursor", cursors.at(-1)!);
          const [result, permissions] = await Promise.all([
            api<{ items: Widget[]; nextCursor: string | null }>(
              "/" + id + "/widgets?" + parameters,
              "GET",
              undefined,
              undefined,
              controller.signal,
            ),
            permissionsRef.current ?? loadAccess(id, controller.signal),
          ]);
          if (active) {
            setWorkspace(id);
            permissionsRef.current = permissions;
            allowEdit(permissions.editTools);
            allowPublish(permissions.publishTools);
            setItems(result.items);
            setNext(result.nextCursor);
            const selectedId = new URLSearchParams(location.search).get("tool");
            if (selectedId && isId(selectedId) && !selecting.current) {
              selecting.current = true;
              try {
                const detail = await api<Widget>(
                  "/" + id + "/widgets/" + selectedId,
                );
                if (detail.workspaceId !== id)
                  throw Error("Workspace mismatch");
                if (active) {
                  choose(detail);
                }
              } finally {
                selecting.current = false;
              }
            }
            warn("");
          }
        } catch (failure) {
          if (active) {
            setItems(undefined);
            choose(undefined);
            warn(reason(failure));
            setNext(null);
          }
        } finally {
          if (active) setFiltering(false);
        }
      },
      typing && query.trim() ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, status, sort, cursors, refresh]);
  useWorkspaceRefresh(() => {
    if (!busy && !filtering && !catalogue) {
      permissionsRef.current = null;
      reload((n) => n + 1);
    }
  });
  if (!workspace && !error)
    return (
      <main className="lib tools-page">
        <Loader label="Loading tools" />
      </main>
    );
  if (catalogue)
    return (
      <main className="lib tools-page">
        <Catalogue
          workspace={workspace}
          editable={editable}
          onCreated={(id) =>
            router.push(
              "/workspaces/builder?workspace=" + workspace + "&tool=" + id,
            )
          }
        />
      </main>
    );
  const libraryHref = "/workspaces/tools?workspace=" + workspace + "&library=1";
  return (
    <main className="lib tools-page">
      <div className="lib-head">
        <div>
          <small>Workspace</small>
          <h1>My tools</h1>
          <p>Create, edit and manage your customer tools.</p>
        </div>
        {workspace && (
          <div className="create-links">
            <Link href={libraryHref}>Template library</Link>
            {editable && (
              <Button onClick={() => chooser.current?.showModal()}>
                <Plus size={17} /> Create tool
              </Button>
            )}
          </div>
        )}
        {workspace && editable && (
          <Overlay
            panel={chooser}
            title="Create tool"
            className="create-chooser"
          >
            <h2>How would you like to start?</h2>
            <p>Your new tool stays private until you publish it.</p>
            <Link href={libraryHref + "&start=manual"}>
              <Plus />
              <span>
                <strong>Start from scratch</strong>Choose your questions, prices
                and results.
              </span>
              <ArrowUpRight />
            </Link>
            <Link href={libraryHref}>
              <Layers3 />
              <span>
                <strong>Choose a template</strong>Try a working example and
                adjust it for your business.
              </span>
              <ArrowUpRight />
            </Link>
          </Overlay>
        )}
      </div>
      <div className="lib-filters" aria-busy={filtering}>
        <label>
          Search saved tools
          <input
            type="search"
            placeholder="Search tools by name…"
            maxLength={120}
            value={query}
            onChange={(event) => {
              setFiltering(true);
              search(event.target.value);
              paginate([""]);
            }}
          />
        </label>
        <Dropdown
          label="Tool status"
          disabled={busy || filtering}
          value={status}
          options={["All", "Draft", "Published", "Archived"]}
          onChange={(value) => {
            setFiltering(true);
            filter(value);
            paginate([""]);
          }}
        />
        <Dropdown
          label="Sort tools"
          disabled={busy || filtering}
          value={sort}
          options={["Recently updated", "Oldest updated", "Name A–Z"]}
          onChange={(value) => {
            setFiltering(true);
            order(value);
            paginate([""]);
          }}
        />
        <Dropdown
          label="Tools layout"
          value={view}
          options={["Grid", "List"]}
          onChange={setView}
        />
      </div>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              warn("");
              reload((value) => value + 1);
            }}
          >
            Retry loading tools
          </Button>
        </div>
      )}
      {!items && !error && <Loader label="Loading tools" />}
      {items?.length === 0 && <p>No saved tools match this view.</p>}
      {editable && (
        <div className="tools-selection">
          <Button
            variant="outline"
            disabled={busy}
            aria-pressed={selectingTools}
            onClick={() => {
              check({});
              setSelectingTools(!selectingTools);
            }}
          >
            <ListChecks size={17} />{" "}
            {selectingTools ? "Done selecting" : "Select tools"}
          </Button>
          {selectingTools && <small>Choose up to 50 tools to archive.</small>}
        </div>
      )}
      {Object.keys(checked).length > 0 && (
        <div className="bulk-tools">
          <span>
            {Object.keys(checked).length}{" "}
            {Object.keys(checked).length === 1 ? "tool" : "tools"} selected
          </span>
          <Button
            disabled={!editable || busy || !Object.keys(checked).length}
            onClick={async () => {
              if (
                !(await confirm({
                  title: "Archive selected tools?",
                  description:
                    "All selected tools will be archived. You can restore them later.",
                  label: "Archive tools",
                }))
              )
                return;
              wait(true);
              warn("");
              const failed: Record<string, Widget> = {};
              let completed = 0;
              for (const tool of Object.values(checked)) {
                try {
                  await api(
                    "/" + workspace + "/widgets/" + tool.id + "/archive",
                    "POST",
                    {},
                    tool.revision,
                  );
                  completed++;
                } catch {
                  failed[tool.id] = tool;
                }
              }
              check(failed);
              reportBulk(
                `${completed} archived. ${Object.keys(failed).length} need review. Reload stale tools before retrying.`,
              );
              wait(false);
              reload((value) => value + 1);
            }}
          >
            <Archive size={16} /> Archive selected tools
          </Button>
          <Button variant="quiet" disabled={busy} onClick={() => check({})}>
            Clear selection
          </Button>
        </div>
      )}
      <p role="status">{filtering && items ? "Updating tools…" : report}</p>
      {items && !editable && <p>Your role has view-only access to tools.</p>}
      <div
        aria-busy={filtering}
        className={view === "Grid" ? "lib-grid" : "lib-list"}
      >
        {items?.map((item) => (
          <article className="panel lib-card tool-card" key={item.id}>
            <div className="tool-card-emblem">
              <Layers3 aria-hidden="true" />
            </div>
            {editable && selectingTools && (
              <label className="tool-card-select">
                <input
                  type="checkbox"
                  checked={!!checked[item.id]}
                  disabled={
                    busy ||
                    item.status === "archived" ||
                    (!checked[item.id] && Object.keys(checked).length >= 50)
                  }
                  onChange={(event) =>
                    check((previous) => {
                      const next = { ...previous };
                      if (event.target.checked) next[item.id] = item;
                      else delete next[item.id];
                      return next;
                    })
                  }
                />
                <span className="sr-only">Select {item.name}</span>
              </label>
            )}
            <div className="kit-tool-top">
              <span className={"bk-badge " + item.status.toLowerCase()}>
                {item.status}
              </span>
              <small>Revision {item.revision}</small>
            </div>
            <h2>{item.name}</h2>
            <p>
              {item.config.fields?.length ?? 0}{" "}
              {(item.config.fields?.length ?? 0) === 1
                ? "question"
                : "questions"}{" "}
              · Customer tool
            </p>
            <div className="tool-card-actions">
              <Link
                className="lib-edit-link tool-edit-action"
                href={
                  "/workspaces/builder?workspace=" +
                  workspace +
                  "&tool=" +
                  item.id
                }
              >
                {editable ? "Edit tool" : "View tool"}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link
                className="lib-edit-link tool-live-link"
                href={
                  "/workspaces/builder?workspace=" +
                  workspace +
                  "&tool=" +
                  item.id +
                  "&view=preview"
                }
              >
                <Play size={15} aria-hidden="true" /> Live preview
              </Link>
              {item.status !== "archived" && (
                <Link
                  className="lib-edit-link tool-share"
                  href={
                    "/publishing?workspace=" + workspace + "&tool=" + item.id
                  }
                >
                  <Share2 size={15} />{" "}
                  {item.status === "published"
                    ? "Share & embed"
                    : "Review & publish"}
                </Link>
              )}
            </div>
            <div className="tool-footer">
              <Button
                variant="quiet"
                className="tool-manage"
                onClick={() => openTool(item)}
              >
                <Settings2 size={16} /> Manage tool
              </Button>
              {editable && (
                <ToolActions
                  workspace={workspace}
                  tool={item}
                  canPublish={canPublish}
                  disabled={busy || filtering}
                  onChange={toolChanged}
                />
              )}
            </div>
          </article>
        ))}
        {view === "Grid" &&
          workspace &&
          items &&
          editable &&
          !selectingTools && (
            <button
              type="button"
              className="tool-create-card"
              onClick={() => chooser.current?.showModal()}
            >
              <span className="tool-create-icon">
                <Plus size={26} aria-hidden="true" />
              </span>
              <strong>Create new tool</strong>
              <span>Choose a template or start from scratch</span>
            </button>
          )}
      </div>
      <nav aria-label="Tools pagination">
        <Button
          variant="outline"
          disabled={busy || filtering || cursors.length === 1}
          onClick={() => paginate(cursors.slice(0, -1))}
        >
          Previous
        </Button>
        <span>Page {cursors.length}</span>
        <Button
          variant="outline"
          disabled={busy || filtering || !next}
          onClick={() => {
            if (next) paginate([...cursors, next]);
          }}
        >
          Next
        </Button>
      </nav>
      <Overlay
        panel={testPanel}
        className="tool-preview-dialog"
        title={"Manage tool · " + (selected?.name ?? "")}
        onClose={() => {
          choose(undefined);

          warn("");
          const url = new URL(location.href);
          url.searchParams.delete("tool");
          history.replaceState(null, "", url);
        }}
      >
        <div className="tool-dialog-heading">
          <small>TOOL SETTINGS</small>
          <h2>{selected?.name}</h2>
        </div>
        {selected && (
          <Lifecycle
            key={selected.id}
            workspace={workspace}
            editable={editable}
            canPublish={canPublish}
            id={selected.id}
            onChange={toolChanged}
          />
        )}
      </Overlay>
    </main>
  );
}
