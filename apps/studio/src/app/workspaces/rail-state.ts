import { useSyncExternalStore } from "react";

// Keep only the active workspace in memory. No account data in browser storage.
type RailState = {
  width: number;
  compact: boolean;
  workspace?: string;
  name?: string;
};
export const railSizes = { compact: 78, min: 220, max: 360, default: 248 };
const initial: RailState = { compact: false, width: railSizes.default };
export function resizeRail(width: number) {
  const compact = width < (railSizes.compact + railSizes.min) / 2;
  const next = compact
    ? state.width
    : Math.max(railSizes.min, Math.min(railSizes.max, Math.round(width)));
  if (compact !== state.compact || next !== state.width)
    update({ ...state, compact, width: next });
}
let state = initial;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function update(next: RailState) {
  state = next;
  listeners.forEach((listener) => listener());
}
export function setRailWorkspace(workspace: string, name: string) {
  if (state.workspace !== workspace || state.name !== name)
    update({ ...state, workspace, name });
}
export function toggleRail() {
  update({ ...state, compact: !state.compact });
}
export function useRail() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initial,
  );
}
