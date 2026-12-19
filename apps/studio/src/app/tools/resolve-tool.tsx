"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, reason } from "../onboarding/store";
export function ResolveTool({
  workspace,
  slug,
  destination,
}: {
  workspace: string;
  slug: string;
  destination: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function resolve() {
      let cursor: string | null = null;
      for (let page = 0; page < 10; page++) {
        const query = new URLSearchParams({ q: slug, limit: "50" });
        if (cursor) query.set("cursor", cursor);
        const result: {
          items: { id: string; slug: string; workspaceId: string }[];
          nextCursor: string | null;
        } = await api(
          "/" + workspace + "/widgets?" + query,
          "GET",
          undefined,
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const match = result.items.find(
          (item) => item.slug === slug && item.workspaceId === workspace,
        );
        if (match) {
          router.replace(
            destination +
              "?" +
              new URLSearchParams({ workspace, tool: match.id }),
          );
          return;
        }
        cursor = result.nextCursor;
        if (!cursor) {
          setError(
            "This tool was not found in this workspace. It may have been deleted or its link may have changed.",
          );
          return;
        }
      }
      setError(
        "Too many matching tools. Open the tool from your workspace library.",
      );
    }
    resolve().catch((error) => {
      if (!controller.signal.aborted) setError(reason(error));
    });
    return () => controller.abort();
  }, [workspace, slug, destination, router, attempt]);
  return (
    <main className="lib">
      <section className="panel lib-card">
        <h1>{error ? "Tool unavailable" : "Opening your tool"}</h1>
        <p role={error ? "alert" : "status"}>
          {error || "Finding the saved tool in your workspace…"}
        </p>
        {error && (
          <button
            onClick={() => {
              setError("");
              retry((value) => value + 1);
            }}
          >
            Try again
          </button>
        )}
        <Link href={"/workspaces/tools?workspace=" + workspace}>
          Back to tools
        </Link>
      </section>
    </main>
  );
}
