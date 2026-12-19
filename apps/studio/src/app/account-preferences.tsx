"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Personal } from "./workspaces/settings/types";

type Preferences = Personal["preferences"];
export const preferencesChanged = "buildkit:account-preferences";
function valid(value: unknown): value is Preferences {
  if (!value || typeof value !== "object") return false;
  return (
    "language" in value &&
    "appearance" in value &&
    typeof value.language === "string" &&
    ["en", "ur", "ar", "es", "nl"].includes(value.language) &&
    typeof value.appearance === "string" &&
    ["light", "dark"].includes(value.appearance)
  );
}
function apply(value?: Preferences) {
  const root = document.documentElement;
  root.dataset.appearance = value?.appearance ?? "light";
  root.dataset.locale = value?.language ?? "en";
  root.dir = value && ["ar", "ur"].includes(value.language) ? "rtl" : "ltr";
  // Studio copy is English; the saved locale controls direction and future localization.
  root.lang = "en";
}
export function AccountPreferences() {
  const pathname = usePathname();
  const active = [
    "/workspaces",
    "/onboarding",
    "/publishing",
    "/billing",
    "/admin",
  ].some((path) => pathname === path || pathname.startsWith(path + "/"));
  const lastApplied = useRef<Preferences | undefined>(undefined);
  const [error, warn] = useState(false);
  const [dismissed, dismiss] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!active) {
      lastApplied.current = undefined;
      apply();
      warn(false);
      return;
    }
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    apply(lastApplied.current);
    let inFlight = false,
      lastRead = 0,
      generation = 0;
    async function load(force = false) {
      if (inFlight || (!force && Date.now() - lastRead < 30000)) return;
      inFlight = true;
      if (retryTimer) clearTimeout(retryTimer);
      const requestGeneration = ++generation;
      lastRead = Date.now();
      try {
        const response = await fetch("/api/settings/account", {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(16000),
          ]),
        });
        if (response.status === 401 || response.status === 403) {
          lastApplied.current = undefined;
          apply();
          warn(false);
          return;
        }
        if (!response.ok) throw Error("Preferences unavailable");
        const value: unknown = await response.json();
        if (
          !value ||
          typeof value !== "object" ||
          !("preferences" in value) ||
          !valid(value.preferences)
        )
          throw Error("Invalid preferences");
        if (!controller.signal.aborted && requestGeneration === generation) {
          lastApplied.current = value.preferences;
          apply(value.preferences);
          retries = 0;
          warn(false);
        }
      } catch {
        if (!controller.signal.aborted && requestGeneration === generation) {
          if (retries < 1) {
            retries++;
            retryTimer = setTimeout(() => void load(true), 1500);
          } else {
            warn(true);
            dismiss(false);
          }
        }
      } finally {
        inFlight = false;
      }
    }
    const focus = () => {
      if (document.visibilityState === "visible") void load();
    };
    const saved = (event: Event) => {
      if (event instanceof CustomEvent && valid(event.detail)) {
        generation++;
        lastApplied.current = event.detail;
        apply(event.detail);
        warn(false);
      }
    };
    void load(true);
    window.addEventListener("focus", focus);
    window.addEventListener(preferencesChanged, saved);
    return () => {
      controller.abort();
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("focus", focus);
      window.removeEventListener(preferencesChanged, saved);
    };
  }, [active, attempt]);
  return active && error && !dismissed ? (
    <aside className="preferences-notice" aria-label="Display preferences">
      <p>
        Saved display preferences are temporarily unavailable. You can continue
        using your workspace.
      </p>
      <button
        onClick={() => {
          warn(false);
          retry((value) => value + 1);
        }}
      >
        Retry display preferences
      </button>
      <button
        onClick={() => dismiss(true)}
        aria-label="Dismiss display preferences notice"
      >
        Dismiss
      </button>
    </aside>
  ) : null;
}
