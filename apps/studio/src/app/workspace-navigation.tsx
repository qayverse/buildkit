"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { isId } from "./onboarding/store";

const destinations = [
  ["/workspaces", "Overview"],
  ["/workspaces/tools", "Tools"],
  ["/workspaces/leads", "Leads"],
  ["/workspaces/resources", "Resources"],
  ["/workspaces/settings", "Settings"],
] as const;
const titles: Record<string, string> = {
  "/workspaces/builder": "Builder",
  "/publishing": "Publishing",
  "/billing": "Billing",
  "/account": "Your account",
};
export function WorkspaceNavigation() {
  const path = usePathname(),
    params = useSearchParams();
  const connected =
    path === "/workspaces" || path.startsWith("/workspaces/") || path in titles;
  if (!connected) return null;
  const workspace = params.get("workspace") ?? "";
  // /workspaces renders its own header and sidebar shell in both the
  // directory and dashboard states; the connected header would duplicate it.
  if (path === "/workspaces") return null;
  const scoped = isId(workspace);
  const href = (target: string) =>
    target + (scoped ? "?workspace=" + workspace : "");
  const title =
    destinations.find(([url]) => url === path)?.[1] ??
    titles[path] ??
    "Workspace";
  return (
    <header className="workspace-shell">
      <div className="workspace-shell-top">
        <Link
          className="workspace-wordmark"
          href="/workspaces"
          aria-label="BuildKit workspaces"
        >
          BuildKit<span className="dot">.</span>
        </Link>
        <Link href="/account">Your account</Link>
      </div>
      <nav aria-label="Breadcrumb">
        <ol>
          <li>
            {path === "/workspaces" && !scoped ? (
              <span aria-current="page">Workspaces</span>
            ) : (
              <Link href="/workspaces">Workspaces</Link>
            )}
          </li>
          {scoped && (
            <li>
              <ChevronRight aria-hidden="true" />
              <Link href={href("/workspaces")}>Workspace</Link>
            </li>
          )}
          {(path !== "/workspaces" || scoped) && (
            <li>
              <ChevronRight aria-hidden="true" />
              <span aria-current="page">{title}</span>
            </li>
          )}
        </ol>
      </nav>
      {scoped && (
        <nav
          className="workspace-destinations"
          aria-label="Workspace navigation"
        >
          {destinations.map(([url, label]) => (
            <Link
              key={url}
              href={href(url)}
              aria-current={path === url ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
