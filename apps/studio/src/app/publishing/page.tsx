import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ConnectedPublishing } from "./connected";
import { workspaceIdPattern } from "../workspace-route";
import "../library/library.css";
import "./publishing.css";
export default async function Publishing({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace } = await searchParams;
  if (!workspace || !workspaceIdPattern.test(workspace))
    redirect("/workspaces");
  return (
    <Suspense fallback={<p role="status">Loading publishing…</p>}>
      <ConnectedPublishing />
    </Suspense>
  );
}
