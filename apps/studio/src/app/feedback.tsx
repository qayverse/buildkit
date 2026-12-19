"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Toast } from "./controls";

type Confirmation = {
  title: string;
  description: string;
  label?: string;
  danger?: boolean;
};
type Feedback = {
  notify: (message: string, announce?: boolean) => void;
  confirm: (options: Confirmation) => Promise<boolean>;
};
const Context = createContext<Feedback | null>(null);
export function StudioFeedback({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const [announce, setAnnounce] = useState(true);
  const [request, setRequest] = useState<Confirmation | null>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = useId(),
    description = useId();
  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setMessage("");
  }, []);
  const notify = useCallback((value: string, shouldAnnounce = true) => {
    if (!value.trim()) return;
    if (timer.current) clearTimeout(timer.current);
    setMessage(value);
    setAnnounce(shouldAnnounce);
    timer.current = setTimeout(() => setMessage(""), 7000);
  }, []);
  const confirm = useCallback((options: Confirmation) => {
    if (pending.current) return Promise.resolve(false);
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setRequest(options);
    });
  }, []);
  const finish = useCallback((accepted: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    panel.current?.close();
    setRequest(null);
    resolve?.(accepted);
    if (trigger.current?.isConnected) trigger.current.focus();
  }, []);
  useEffect(() => {
    if (request && !panel.current?.open) panel.current?.showModal();
  }, [request]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      pending.current?.(false);
    },
    [],
  );
  return (
    <Context.Provider value={{ notify, confirm }}>
      {children}
      <Toast message={message} dismiss={dismiss} announce={announce} />
      <dialog
        ref={panel}
        className="bk-dialog bk-confirm"
        aria-labelledby={heading}
        aria-describedby={description}
        onCancel={(event) => {
          event.preventDefault();
          finish(false);
        }}
        onClose={() => {
          if (pending.current) finish(false);
        }}
      >
        <h2 id={heading}>{request?.title}</h2>
        <p id={description}>{request?.description}</p>
        <div className="bk-line">
          <Button variant="outline" autoFocus onClick={() => finish(false)}>
            Cancel
          </Button>
          <Button
            variant={request?.danger ? "danger" : "solid"}
            onClick={() => finish(true)}
          >
            {request?.label ?? "Confirm"}
          </Button>
        </div>
      </dialog>
    </Context.Provider>
  );
}
export function useFeedback() {
  const feedback = useContext(Context);
  if (!feedback) throw new Error("StudioFeedback is required");
  return feedback;
}
export function useNotice(message: string) {
  const { notify } = useFeedback();
  useEffect(() => {
    if (message) notify(message, false);
  }, [message, notify]);
}
