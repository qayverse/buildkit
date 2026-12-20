"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import styles from "./demo-banner.module.css";

const key = "buildkit.demo.dismissed.v1";
let dismissed = false;
let status: Promise<boolean> | undefined;

function isDemo() {
  // A missing quota on an older API is not proof that the demo is active.
  status ??= fetch("/api/workspaces?limit=1", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error("Workspace unavailable");
      const data: { creationQuota?: unknown } = await response.json();
      return data.creationQuota === null;
    })
    .catch(() => {
      status = undefined;
      return false;
    });
  return status;
}

export function DemoBanner() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      dismissed ||= sessionStorage.getItem(key) === "1";
    } catch {
      // Keep dismissal in memory when storage is blocked.
    }
    if (dismissed) return;
    let mounted = true;
    void isDemo().then((active) => {
      if (mounted && !dismissed) setVisible(active);
    });
    return () => { mounted = false; };
  }, []);

  if (!visible) return null;
  return (
    <aside className={styles.notice} aria-label="Demo access">
      <Sparkles size={18} aria-hidden />
      <span><strong>Free for everyone during the demo.</strong>{" "}
        Create, publish and test as many tools as you like. No payment or plan limits.
      </span>
      <button
        type="button"
        aria-label="Dismiss demo notice"
        onClick={() => {
          dismissed = true;
          setVisible(false);
          try { sessionStorage.setItem(key, "1"); } catch { /* In-memory fallback */ }
        }}
      >
        <X size={18} aria-hidden />
      </button>
    </aside>
  );
}
