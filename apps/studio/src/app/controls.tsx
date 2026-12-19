"use client";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
  Trash2,
  X,
} from "lucide-react";
export function Button({
  variant = "solid",
  type = "button",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  variant?: "solid" | "outline" | "danger" | "quiet";
}) {
  return (
    <button
      type={type}
      className={"bk-button " + variant + " " + className}
      {...props}
    />
  );
}
export function Field({
  label,
  error,
  hint,
  trailing,
  id,
  ...props
}: ComponentProps<"input"> & {
  label: string;
  error?: string;
  hint?: string;
  trailing?: ReactNode;
}) {
  const auto = useId(),
    key = id ?? auto;
  return (
    <div className="bk-field">
      <label htmlFor={key}>{label}</label>
      {trailing ? (
        <span className="bk-input-wrap">
          <input
            {...props}
            id={key}
            aria-invalid={!!error}
            aria-describedby={error || hint ? key + "-note" : undefined}
          />{" "}
          {trailing}
        </span>
      ) : (
        <input
          {...props}
          id={key}
          aria-invalid={!!error}
          aria-describedby={error || hint ? key + "-note" : undefined}
        />
      )}
      {(error || hint) && (
        <small id={key + "-note"} role={error ? "alert" : undefined}>
          {error || hint}
        </small>
      )}
    </div>
  );
}
export function Overlay({
  panel,
  title,
  drawer,
  children,
}: {
  panel: RefObject<HTMLDialogElement | null>;
  title: string;
  drawer?: boolean;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={panel}
      aria-label={title}
      className={drawer ? "drawer" : "bk-dialog"}
    >
      <button
        type="button"
        className="close"
        aria-label={"Close " + title}
        onClick={() => panel.current?.close()}
      >
        <X />
      </button>
      {children}
    </dialog>
  );
}
export function ConfirmDelete({
  name,
  onDelete,
}: {
  name: string;
  onDelete: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button variant="quiet" onClick={() => panel.current?.showModal()}>
        <Trash2 />
        Delete draft
      </Button>
      <Overlay panel={panel} title="deletion">
        <div className="bk-danger">
          <Trash2 />
        </div>
        <h2>Delete draft?</h2>
        <p>
          “{name}” will be removed from this browser. This cannot be undone.
        </p>
        <div className="bk-line">
          <Button variant="outline" onClick={() => panel.current?.close()}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              panel.current?.close();
              onDelete();
            }}
          >
            Delete permanently
          </Button>
        </div>
      </Overlay>
    </>
  );
}
export function Toast({
  message,
  dismiss,
  announce = true,
}: {
  message: string;
  dismiss: () => void;
  announce?: boolean;
}) {
  return message ? (
    <div role={announce ? "status" : undefined} className="bk-toast">
      <CheckCircle2 />
      {message}
      <button type="button" aria-label="Dismiss" onClick={dismiss}>
        <X />
      </button>
    </div>
  ) : null;
}
export function State({
  title,
  detail,
  failed,
  children,
}: {
  title: string;
  detail: string;
  failed?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="bk-state" role={failed ? "alert" : "status"}>
      {failed ? <AlertCircle /> : <Inbox />}
      <h2>{title}</h2>
      <p>{detail}</p>
      {children}
    </div>
  );
}
export function Loader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="bk-loader" role="status" aria-label={label}>
      <span className="bk-loader-mark" aria-hidden>
        B<span className="dot">.</span>
      </span>
      <span>{label}…</span>
    </div>
  );
}
export function Skeleton() {
  return (
    <div role="status">
      <Loader label="Loading workspace" />
      <div className="bk-loading" aria-hidden>
        <div />
        <div />
        <div />
      </div>
    </div>
  );
}
export function Tooltip({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
}) {
  const [hidden, hide] = useState(false);
  return (
    <span className="bk-tip">
      <button
        type="button"
        aria-label={label}
        onFocus={() => hide(false)}
        onMouseEnter={() => hide(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") hide(true);
        }}
        onClick={() => {
          hide(true);
          onClick();
        }}
      >
        {children}
      </button>
      {!hidden && <span role="tooltip">{label}</span>}
    </span>
  );
}
export function SearchPicker({
  label,
  items,
  pick,
}: {
  label: string;
  items: string[];
  pick: (index: number) => void;
}) {
  const [query, set] = useState(""),
    [active, focus] = useState(0),
    [expanded, toggle] = useState(false);
  const id = useId();
  const matches = items
    .map((text, index) => ({ text, index }))
    .filter((item) =>
      item.text.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, 12);
  function select(i: number) {
    const match = matches[i];
    if (match) {
      set(match.text);
      toggle(false);
      pick(match.index);
    }
  }
  function move(i: number) {
    focus(i);
    document.getElementById(id + i)?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className="bk-picker">
      <Search />
      <input
        role="combobox"
        aria-autocomplete="list"
        aria-label={label}
        placeholder={label}
        aria-expanded={expanded}
        aria-controls={id}
        aria-activedescendant={
          expanded && matches[active] ? id + active : undefined
        }
        value={query}
        onFocus={() => toggle(true)}
        onClick={() => toggle(true)}
        onBlur={() => toggle(false)}
        onChange={(e) => {
          set(e.target.value);
          focus(0);
          toggle(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && expanded) {
            e.preventDefault();
            toggle(false);
          }
          if (e.key === "Enter" && expanded) {
            e.preventDefault();
            select(active);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            toggle(true);
            if (matches.length)
              move(
                expanded
                  ? (active +
                      (e.key === "ArrowDown" ? 1 : -1) +
                      matches.length) %
                      matches.length
                  : 0,
              );
          }
        }}
      />
      <div role="listbox" aria-label={label} id={id} hidden={!expanded}>
        {matches.map(({ text, index }, i) => (
          <div
            role="option"
            aria-selected={active === i}
            id={id + i}
            key={index}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => select(i)}
          >
            {text}
          </div>
        ))}
      </div>
      {expanded && !matches.length && (
        <p role="status">No matches. Try a shorter search.</p>
      )}
    </div>
  );
}
export function DataTable<T>({
  name,
  rows,
  columns,
  rowKey,
  size = 6,
}: {
  name: string;
  rows: T[];
  columns: { label: string; cell: (item: T) => ReactNode }[];
  rowKey: (item: T) => string;
  size?: number;
}) {
  const [index, go] = useState(0);
  const pages = Math.ceil(rows.length / size),
    page = Math.max(0, Math.min(pages - 1, index));
  return (
    <>
      <div className="bk-data">
        <table aria-label={name}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * size, (page + 1) * size).map((item) => (
              <tr key={rowKey(item)}>
                {columns.map((c) => (
                  <td key={c.label}>{c.cell(item)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="bk-pages">
          <small aria-live="polite">
            Page {page + 1} of {pages}
          </small>
          <Button
            variant="outline"
            aria-label="Previous page"
            disabled={!page}
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            aria-label="Next page"
            disabled={page + 1 >= pages}
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </>
  );
}
