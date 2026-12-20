"use client";
import { DemoBanner } from "./demo-banner";
import { useRef } from "react";
import { resizeRail, railSizes } from "./workspaces/rail-state";
import { AccountMenu } from "./account/account";
import Link from "next/link";
import { Brand } from "./brand";
import { WorkspaceActions } from "./workspaces/workspace-actions";
import { refreshWorkspace } from "./workspaces/refresh";
import "./workspaces/dashboard.css";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BookOpen,
  BarChart3,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronsUpDown,
  History,
  Layers,
  LayoutDashboard,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";
import { isId } from "./onboarding/store";
import { useRail, toggleRail } from "./workspaces/rail-state";
import "./workspace-navigation.css";

const destinations = [
  ["/workspaces", "Overview", LayoutDashboard, "Overview"],
  ["/workspaces/tools", "My tools", Boxes, ""],
  ["/workspaces", "Analytics", ChartNoAxesCombined, "Analytics"],
  ["/workspaces/leads", "Leads", Users, ""],
  ["/workspaces", "Activity", History, "Activity"],
  ["/workspaces/tools", "Templates", Layers, ""],
  ["/workspaces/resources", "Business resources", BarChart3, ""],
  ["/workspaces/settings", "Settings", Settings2, ""],
  ["/billing", "Plan & usage", Sparkles, ""],
  ["/workspaces/guide", "Product guide", BookOpen, ""],
] as const;

type NavigationProps = {
  workspace: string;
  name?: string;
  mobile?: boolean;
  count?: number;
};
export function WorkspaceRail(props: NavigationProps) {
  const { compact, width } = useRail();
  const start = useRef<{ x: number; width: number; direction: number } | null>(
    null,
  );
  const size = compact ? railSizes.compact : width;
  const label = compact ? "Expand sidebar" : "Collapse sidebar";
  return (
    <aside
      className="rail studio-rail"
      data-compact={compact}
      style={{ width: size }}
    >
      <WorkspaceNavigation {...props} />
      <div
        className="rail-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        tabIndex={0}
        aria-valuemin={railSizes.compact}
        aria-valuemax={railSizes.max}
        aria-valuenow={size}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = {
            x: e.clientX,
            width: size,
            direction: e.currentTarget.matches(":dir(rtl)") ? -1 : 1,
          };
        }}
        onPointerMove={(e) => {
          if (start.current && e.currentTarget.hasPointerCapture(e.pointerId))
            resizeRail(
              start.current.width +
                (e.clientX - start.current.x) * start.current.direction,
            );
        }}
        onLostPointerCapture={() => {
          start.current = null;
        }}
        onDoubleClick={() => resizeRail(railSizes.default)}
        onKeyDown={(e) => {
          const rtl = e.currentTarget.matches(":dir(rtl)");
          if (e.key === "Home") resizeRail(railSizes.compact);
          else if (e.key === "End") resizeRail(railSizes.max);
          else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            const expand = (e.key === "ArrowRight") !== rtl;
            resizeRail(
              expand
                ? Math.max(railSizes.min, size + 16)
                : size <= railSizes.min
                  ? railSizes.compact
                  : size - 16,
            );
          } else return;
          e.preventDefault();
        }}
      />

      <button
        type="button"
        className="rail-toggle"
        aria-label={label}
        title={label}
        aria-expanded={!compact}
        onClick={toggleRail}
      >
        <ChevronLeft size={16} />
      </button>
    </aside>
  );
}
export function WorkspaceNavigation({
  workspace,
  name,
  mobile = false,
  count,
}: NavigationProps) {
  const path = usePathname(),
    params = useSearchParams();
  const rail = useRail();
  const scoped = isId(workspace);
  const title =
    name || (rail.workspace === workspace && rail.name) || "Switch workspace";
  const root = scoped ? "/workspaces?workspace=" + workspace : "/workspaces";
  function closeMobile(event: React.MouseEvent<HTMLDivElement>) {
    if (
      !mobile ||
      !(event.target instanceof Element) ||
      !event.target.closest("a")
    )
      return;
    event.currentTarget.closest("details")?.removeAttribute("open");
    event.currentTarget.closest("dialog")?.close();
  }
  return (
    <div className="studio-links" onClick={closeMobile}>
      <Brand href={root} className="rail-brand" />
      <Link
        className="rail-switch"
        href="/workspaces"
        title={title}
        aria-label={"Switch workspace, " + title}
      >
        <Building2 aria-hidden="true" />
        <span>{title}</span>
        <ChevronsUpDown aria-hidden="true" />
      </Link>
      <nav aria-label={mobile ? "Workspace mobile" : "Workspace"}>
        {destinations.map(([target, label, Icon, view]) => {
          const query = new URLSearchParams(scoped ? { workspace } : {});
          if (view) query.set("view", view);
          const templates = label === "Templates";
          if (templates) query.set("library", "1");
          const current =
            path === target &&
            (!view || (params.get("view") ?? "Overview") === view) &&
            (target !== "/workspaces/tools" ||
              params.has("library") === templates);
          return (
            <Link
              key={label}
              className="rail-item"
              data-section={label}
              title={label}
              aria-label={label}
              href={
                scoped
                  ? target + "?" + query
                  : label === "Product guide"
                    ? target
                    : "/workspaces"
              }
              aria-current={current ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
              {label === "My tools" && count !== undefined && (
                <small>{count.toLocaleString()}</small>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="rail-account">
        <AccountMenu workspace={workspace} />
      </div>
    </div>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    params = useSearchParams();
  const workspace = params.get("workspace") ?? "";
  const title =
    path === "/account"
      ? "Your account"
      : path === "/publishing"
        ? "Publishing"
        : path === "/onboarding"
          ? "Setup"
          : path === "/billing/local"
            ? "Billing"
            : path === "/workspaces/builder"
              ? "Tool builder"
              : path === "/workspaces/tools" && params.has("library")
                ? "Template library"
                : (destinations.find(([route]) => route === path)?.[1] ??
                  "Workspace");
  const connected =
    path.startsWith("/workspaces/") ||
    [
      "/publishing",
      "/billing",
      "/billing/local",
      "/account",
      "/analytics",
      "/onboarding",
    ].includes(path);
  if (!connected || path === "/workspaces") return <>{children}</>;
  return (
    <div className="app-shell">
      <WorkspaceRail workspace={workspace} />
      <div className="app-main">
        <div className="workspace-topbar" role="banner">
          <details className="app-mobile-nav">
            <summary>Menu</summary>
            <WorkspaceNavigation workspace={workspace} mobile />
          </details>
          <strong>{title}</strong>
          <WorkspaceActions
            key={workspace + path}
            workspace={isId(workspace) ? workspace : ""}
            canEdit={isId(workspace)}
            recent={[]}
            onRefresh={refreshWorkspace}
          />
        </div>
        <DemoBanner />
        <div
          key={
            workspace +
            ":" +
            (path === "/workspaces/builder" || path === "/publishing"
              ? (params.get("tool") ?? "")
              : "")
          }
          className="workspace-content"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
