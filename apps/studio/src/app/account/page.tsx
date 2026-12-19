import { redirect } from "next/navigation";
import { personalSettings, type WorkspaceQuery } from "../workspace-route";

export default async function AccountRedirect({
  searchParams,
}: {
  searchParams: Promise<WorkspaceQuery>;
}) {
  redirect(personalSettings((await searchParams).workspace));
}
