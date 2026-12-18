"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Brand } from "../../shared";
import { Button, Skeleton } from "../../controls";
function Unsubscribe() {
  const params = useSearchParams(),
    token = params.get("token") ?? "";
  const [busy, wait] = useState(false),
    [done, finish] = useState(false),
    [error, warn] = useState("");
  return (
    <main className="lib">
      <Brand />
      <section
        className="panel"
        style={{
          maxWidth: 560,
          margin: "80px auto",
          padding: 40,
          borderRadius: 24,
        }}
      >
        <small>Your notification preferences</small>
        <h1>
          {done
            ? "You have been unsubscribed."
            : "Keep your inbox on your terms."}
        </h1>
        <p>
          {done
            ? "Lead email notifications are disabled for this address and workspace. You can enable them again in notification settings."
            : "Confirm below to stop new lead emails for this workspace. Your account and saved tools stay available."}
        </p>
        {error && <p role="alert">{error}</p>}
        {!done && (
          <Button
            disabled={busy || !token}
            onClick={async () => {
              wait(true);
              warn("");
              try {
                const response = await fetch("/api/notifications/unsubscribe", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ token }),
                  signal: AbortSignal.timeout(15000),
                });
                if (!response.ok)
                  throw Error(
                    response.status === 400
                      ? "This link is invalid or expired. Update your preferences after signing in."
                      : "Could not update notifications. Try again shortly.",
                  );
                finish(true);
              } catch (error) {
                warn(
                  error instanceof Error
                    ? error.message
                    : "Could not update notifications.",
                );
              } finally {
                wait(false);
              }
            }}
          >
            {busy ? "Updating preferences..." : "Unsubscribe from lead emails"}
          </Button>
        )}
        <p>
          <Link href="/sign-in">Return to your workspace</Link>
        </p>
      </section>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Unsubscribe />
    </Suspense>
  );
}
