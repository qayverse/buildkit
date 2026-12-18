"use client";
import Link from "next/link";
import { Brand, useWorkspace } from "../shared";
import { CustomerWidget } from "./widget";
import "./widget.css";

export default function CustomerPreview() {
  const { data, fallback } = useWorkspace();
  if (!data) return fallback;
  const id = new URLSearchParams(location.search).get("id");
  const tool = data.tools.find((item) => item.id === id && !item.archived);
  return (
    <main
      style={{
        minHeight: "100dvh",
        padding: "clamp(16px, 4vw, 48px)",
        background: "#f4f2fb",
      }}
    >
      <nav
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 28,
        }}
      >
        <Brand />
        <Link href={"/tools/detail?id=" + encodeURIComponent(id ?? "")}>
          Back to tool
        </Link>
      </nav>
      {tool ? (
        <CustomerWidget tool={tool} />
      ) : (
        <p role="alert">This preview is unavailable.</p>
      )}
    </main>
  );
}
