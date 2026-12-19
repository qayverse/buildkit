"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Brand } from "../shared";
import { Button, Skeleton } from "../controls";
import { settingsApi as call, failure } from "../workspaces/settings/client";
import "../library/library.css";
export default function Join() {
  return (
    <Suspense
      fallback={
        <main className="lib">
          <Skeleton />
        </main>
      }
    >
      <Invitation />
    </Suspense>
  );
}
function Invitation() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "",
    [value, setValue] = useState<{
      workspaceName: string;
      workspaceId: string;
      role: string;
      expiresAt: string;
    }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return;
    }
    call<{
      workspaceName: string;
      workspaceId: string;
      role: string;
      expiresAt: string;
    }>("/api/settings/invitations/preview?token=" + token)
      .then((value) => {
        if (active) setValue(value);
      })
      .catch((e) => {
        if (active) setError(failure(e));
      });
    return () => {
      active = false;
    };
  }, [token]);
  return (
    <main className="lib" style={{ maxWidth: 660, paddingTop: 60 }}>
      <Brand />
      <section className="panel lib-card">
        <small>A PLACE FOR YOUR NEXT GREAT IDEA</small>
        <h1>
          {value ? "Join " + value.workspaceName : "Your team invitation"}
        </h1>
        {(error || !/^[a-f0-9]{64}$/.test(token)) && (
          <p role="alert">
            {error ||
              "This invitation link is invalid. Ask your administrator for a fresh link."}
          </p>
        )}
        {!value && !error && <Skeleton />}
        {value && (
          <>
            <p>
              You have been invited as an <strong>{value.role}</strong>. Accept
              using the email address that received the invitation.
            </p>
            <p>Expires {new Date(value.expiresAt).toLocaleString()}</p>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const result = await call<{ workspaceId: string }>(
                    "/api/settings/invitations/accept",
                    "POST",
                    { token },
                  );
                  router.push("/workspaces?workspace=" + result.workspaceId);
                } catch (e) {
                  setError(failure(e));
                  setBusy(false);
                }
              }}
            >
              Accept invitation
            </Button>
          </>
        )}
        <p>
          <Link href="/sign-in">Sign in with the invited email</Link>, then open
          this invitation link again.
        </p>
      </section>
    </main>
  );
}
