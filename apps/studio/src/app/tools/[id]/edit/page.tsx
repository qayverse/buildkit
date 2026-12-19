import { notFound, redirect } from "next/navigation";
import {
  workspaceIdPattern,
  workspaceRedirect,
  type WorkspaceQuery,
} from "../../../workspace-route";
import { ResolveTool } from "../../resolve-tool";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<WorkspaceQuery>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (workspaceIdPattern.test(id))
    return workspaceRedirect(
      Promise.resolve({ ...query, tool: id }),
      "/workspaces/builder",
    );
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 120) notFound();
  if (
    typeof query.workspace !== "string" ||
    !workspaceIdPattern.test(query.workspace)
  )
    redirect("/workspaces");
  return (
    <ResolveTool
      workspace={query.workspace}
      slug={id}
      destination="/workspaces/builder"
    />
  );
}
