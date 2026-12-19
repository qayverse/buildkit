"use client";
import { useRef, useState } from "react";
import {
  GlobeLock,
  Archive,
  ArchiveRestore,
  Copy,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import { useFeedback } from "../../feedback";
import { api, reason } from "../../onboarding/store";

type Tool = { id: string; name: string; revision: number; status: string };
const actions = {
  unpublish: {
    icon: GlobeLock,
    label: "Unpublish",
    success: "Tool unpublished and saved as a draft.",
  },
  duplicate: { icon: Copy, label: "Duplicate", success: "Draft copy created." },
  archive: { icon: Archive, label: "Archive", success: "Tool archived." },
  restore: {
    icon: ArchiveRestore,
    label: "Restore",
    success: "Tool restored as a draft.",
  },
  delete: { icon: Trash2, label: "Delete", success: "Tool deleted." },
};
type Action = keyof typeof actions;

export function ToolActions({
  tool,
  workspace,
  disabled,
  onChange,
  onPending,
  canPublish,
}: {
  canPublish: boolean;
  tool: Tool;
  workspace: string;
  disabled: boolean;
  onChange: (message: string) => void;
  onPending?: (pending: boolean) => void;
}) {
  const { confirm } = useFeedback();
  const [pending, setPending] = useState<Action>();
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function run(kind: Action) {
    if (disabled || lock.current) return;
    lock.current = true;
    setError("");
    try {
      const action = actions[kind];
      const live =
        tool.status === "published"
          ? " The public link and embedded tool will stop working."
          : "";
      if (
        kind !== "duplicate" &&
        !(await confirm({
          title: action.label + " “" + tool.name + "”?",
          description:
            kind === "unpublish"
              ? "The public link and embeds will stop working. Your draft and saved versions will be kept."
              : kind === "delete"
                ? "This removes the tool from your workspace. You cannot undo this here." +
                  live
                : kind === "archive"
                  ? "You can restore this tool later as a draft." + live
                  : "This returns the tool to your drafts. Publish it separately when ready.",
          danger: kind === "delete" || kind === "unpublish",
          label: action.label + " tool",
        }))
      )
        return;
      setPending(kind);
      onPending?.(true);
      const path = "/" + workspace + "/widgets/" + tool.id;
      await api(
        path + (kind === "delete" ? "" : "/" + kind),
        kind === "delete" ? "DELETE" : "POST",
        kind === "duplicate" ? { slug: "copy-" + crypto.randomUUID() } : {},
        tool.revision,
      );
      onChange(action.success);
    } catch (e) {
      setError(reason(e));
    } finally {
      setPending(undefined);
      onPending?.(false);
      lock.current = false;
    }
  }
  const visible: Action[] = [
    "duplicate",
    ...(canPublish && tool.status === "published"
      ? ["unpublish" as const]
      : []),
    tool.status === "archived" ? "restore" : "archive",
    "delete",
  ];
  return (
    <div
      className="tool-quick"
      role="group"
      aria-label={"Actions for " + tool.name}
    >
      {visible.map((kind) => {
        const { icon: Icon, label } = actions[kind];
        return (
          <button
            type="button"
            key={kind}
            data-action={kind}
            disabled={disabled || !!pending}
            aria-label={label + " tool " + tool.name}
            title={label + " tool"}
            onClick={() => run(kind)}
          >
            {pending === kind ? (
              <LoaderCircle size={15} aria-hidden />
            ) : (
              <Icon size={15} aria-hidden />
            )}
            {pending === kind ? "Working…" : label}
          </button>
        );
      })}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
