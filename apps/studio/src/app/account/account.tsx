"use client";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import {
  Building2,
  ChevronDown,
  LogOut,
  Settings2,
  UserRound,
} from "lucide-react";
import {
  confirmEditorExit,
  finishSignOut,
} from "../workspaces/builder/unsaved";
import { send } from "../auth/client";
import { personalSettings } from "../workspace-route";
import "./account.css";

export function SignOut() {
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState("");
  return (
    <>
      <button
        type="button"
        className="session-exit"
        disabled={busy}
        onClick={async () => {
          if (busy || !confirmEditorExit()) return;
          setBusy(true);
          warn("");
          try {
            const result = await send("logout");
            if (result.step === "local" || result.step === "out") {
              finishSignOut();
              location.replace("/sign-in?step=" + result.step);
              return;
            }
            warn(result.message || "Could not sign out. Please try again.");
          } catch {
            warn("Connection interrupted. Please try again.");
          }
          setBusy(false);
        }}
      >
        <LogOut size={17} />
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function AccountMenu({ workspace = "" }: { workspace?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  function close() {
    popup.current?.hidePopover();
    trigger.current?.closest("dialog")?.close();
    trigger.current?.closest("details")?.removeAttribute("open");
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="account-trigger"
        aria-label="Your account"
        title="Your account"
        popoverTarget={id}
      >
        <UserRound size={18} />
        <span>Your account</span>
        <ChevronDown size={15} />
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        role="group"
        aria-label="Account actions"
        className="account-popover"
        onToggle={(event) => {
          const panel = event.currentTarget;
          if (!panel.matches(":popover-open") || !trigger.current) return;
          const rect = trigger.current.getBoundingClientRect();
          const gap = 8;
          panel.style.left =
            Math.max(
              gap,
              Math.min(rect.left, window.innerWidth - panel.offsetWidth - gap),
            ) + "px";
          panel.style.top =
            Math.max(
              gap,
              rect.bottom + gap + panel.offsetHeight > window.innerHeight
                ? rect.top - panel.offsetHeight - gap
                : rect.bottom + gap,
            ) + "px";
        }}
      >
        <Link href={personalSettings(workspace)} onClick={close}>
          <Settings2 size={17} />
          Personal settings
        </Link>
        <Link href="/workspaces" onClick={close}>
          <Building2 size={17} />
          Open workspaces
        </Link>
        <SignOut />
      </div>
    </>
  );
}
