import { redirect } from "next/navigation";
import { workspaceIdPattern } from "../workspace-route";
import { Journey } from "./journey";
import "./setup.css";

export default async function Onboarding({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string; session?: string }>;
}) {
  const { workspace, session } = await searchParams;
  if (!workspace || !workspaceIdPattern.test(workspace))
    redirect("/workspaces");
  return (
    <Journey
      key={JSON.stringify([workspace, session])}
      workspace={workspace ?? null}
      session={session ?? null}
    />
  );
}
