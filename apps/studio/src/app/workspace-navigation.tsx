"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  Layers,
  LayoutDashboard,
  Settings2,
  UserRound,
  Users,
} from "lucide-react";
import { isId } from "./onboarding/store";
import { Brand } from "./shared";

const destinations = [
  ["/workspaces", "Overview", LayoutDashboard],
  ["/workspaces/tools", "My tools", Layers],
  ["/workspaces/leads", "Leads", Users],
  ["/workspaces/resources", "Business resources", Layers],
  ["/workspaces/settings", "Settings", Settings2],
] as const;

/** One authoritative shell for connected routes. /workspaces renders its
 * own directory/dashboard shell, so it opts out here. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    params = useSearchParams();
  const workspace = params.get("workspace") ?? "";
  const scoped = isId(workspace);
  const connected =
    path.startsWith("/workspaces/") ||
    ["/publishing", "/billing", "/account", "/analytics"].includes(path);
  if (!connected || path === "/workspaces") return <>{children}</>;
  const href = (target: string) =>
    target + (scoped ? "?workspace=" + workspace : "");
  return (
    <div className="app-shell">
      <aside className="rail app-rail">
        <Brand />
        <nav aria-label="Workspace">
          {destinations.map(([url, label, Icon]) => (
            <a
              key={url}
              href={href(url)}
              aria-current={path === url ? "page" : undefined}
            >
              <Icon /> {label}
            </a>
          ))}
          <a
            href={href("/analytics")}
            aria-current={path === "/analytics" ? "page" : undefined}
          >
            <BarChart3 /> Analytics
          </a>
          <a
            href={href("/billing")}
            aria-current={path === "/billing" ? "page" : undefined}
          >
            <CreditCard /> Plan & usage
          </a>
        </nav>
        <div className="bottom">
          <Link href="/account">
            <UserRound /> Your account
          </Link>
          <Link href="/workspaces">Switch workspace</Link>
        </div>
      </aside>
      <div className="app-main">
        <details className="app-mobile-nav">
          <summary>Menu</summary>
          <nav aria-label="Workspace mobile">
            {destinations.map(([url, label]) => (
              <a
                key={url}
                href={href(url)}
                aria-current={path === url ? "page" : undefined}
              >
                {label}
              </a>
            ))}
            <a href={href("/analytics")}>Analytics</a>
            <a href={href("/billing")}>Plan & usage</a>
            <Link href="/account">Your account</Link>
            <Link href="/workspaces">Switch workspace</Link>
          </nav>
        </details>
        {children}
      </div>
    </div>
  );
}
