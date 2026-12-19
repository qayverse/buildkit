import { redirect } from "next/navigation";
export type WorkspaceQuery = Record<string, string | string[] | undefined>;
export const workspaceIdPattern =
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function personalSettings(workspace: WorkspaceQuery["workspace"]) {
  const query = new URLSearchParams({ tab: "personal" });
  if (typeof workspace === "string" && workspaceIdPattern.test(workspace))
    query.set("workspace", workspace);
  return "/workspaces/settings?" + query;
}
export async function workspaceRedirect(
  searchParams: Promise<WorkspaceQuery>,
  destination: string,
  extras: Record<string, string> = {},
) {
  const raw = await searchParams;
  const workspace = typeof raw.workspace === "string" ? raw.workspace : "";
  if (!workspaceIdPattern.test(workspace)) redirect("/workspaces");
  const query = new URLSearchParams({ workspace, ...extras });
  const tool =
    typeof raw.tool === "string"
      ? raw.tool
      : typeof raw.id === "string"
        ? raw.id
        : "";
  if (workspaceIdPattern.test(tool)) query.set("tool", tool);
  if (typeof raw.session === "string" && workspaceIdPattern.test(raw.session))
    query.set("session", raw.session);
  return redirect(destination + "?" + query);
}
