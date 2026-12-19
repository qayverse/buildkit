import { AccessShell } from "../sign-in/shell";
export const dynamic = "force-dynamic";
export default function ResetPassword() {
  return <AccessShell step="reset" />;
}
