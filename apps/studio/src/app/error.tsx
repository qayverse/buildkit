"use client";

import Link from "next/link";
import { RotateCw } from "lucide-react";
import { Button, State } from "./controls";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="empty">
      <State
        failed
        title="Something went wrong"
        detail="We couldn’t load this view. Try again or return to your dashboard."
      >
        <div className="bk-line">
          <Button onClick={reset}>
            <RotateCw />
            Try again
          </Button>
          <Link className="bk-button outline" href="/">
            Back to dashboard
          </Link>
        </div>
      </State>
    </main>
  );
}
