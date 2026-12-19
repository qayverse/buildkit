import { workspaceRedirect, type WorkspaceQuery } from "../workspace-route";
export default function Page({
  searchParams,
}: {
  searchParams: Promise<WorkspaceQuery>;
}) {
  return workspaceRedirect(searchParams, "/workspaces", { view: "Analytics" });
}
