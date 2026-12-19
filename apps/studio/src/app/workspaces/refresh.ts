"use client";
import { useEffect } from "react";
const refreshEvent = "buildkit:refresh-workspace";
export function refreshWorkspace() {
  window.dispatchEvent(new Event(refreshEvent));
}
export function useWorkspaceRefresh(refresh: () => void) {
  useEffect(() => {
    window.addEventListener(refreshEvent, refresh);
    return () => window.removeEventListener(refreshEvent, refresh);
  }, [refresh]);
}
