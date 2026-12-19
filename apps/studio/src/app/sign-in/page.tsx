import { redirect } from "next/navigation";
import { AccessShell } from "./shell";
import { returnDestination } from "../auth/paths";
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; returnTo?: string }>;
}) {
  const { step, returnTo } = await searchParams;
  if (step === "reset") redirect("/reset-password");
  return (
    <AccessShell
      step={step === "account" ? undefined : step}
      returnTo={returnDestination(returnTo)}
    />
  );
}
