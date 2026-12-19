"use client";
import {
  useEffect,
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
  className = "",
  onClose,
  children,
}: {
  panel: RefObject<HTMLDialogElement | null>;
  title: string;
  drawer?: boolean;
  className?: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={panel}
      onClose={onClose}
      aria-label={title}
      className={(drawer ? "drawer" : "bk-dialog") + " " + className}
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
// A chain of dependent reads should show the brand only once.
let lastLoaderEnd = -Infinity;
const loaderDelay = 550;
const loaderCooldown = 4000;
export function Loader({ label = "Loading workspace" }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let displayed = false;
    const timer = window.setTimeout(() => {
      if (performance.now() - lastLoaderEnd < loaderCooldown) return;
      displayed = true;
      setVisible(true);
    }, loaderDelay);
    return () => {
      clearTimeout(timer);
      if (displayed) lastLoaderEnd = performance.now();
    };
  }, []);
  return (
    <div className="bk-fetch" role="status" aria-label={label}>
      {visible ? (
        <div className="bk-loader">
          <span aria-hidden="true">
            B<i>.</i>
          </span>
          {label}…
        </div>
      ) : (
        <LoadingLines />
      )}
    </div>
  );
}
function LoadingLines() {
  return (
    <div aria-hidden="true" className="bk-loading">
      <div />
      <div />
      <div />
    </div>
  );
}
export function FetchError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div role="alert" className="bk-fetch-error">
      <span>{message}</span>
      <Button variant="outline" onClick={retry}>
        Retry
      </Button>
    </div>
  );
}
export function Skeleton({ label = "Loading content" }: { label?: string }) {
  return (
    <div role="status" aria-label={label}>
      <LoadingLines />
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
  onQuery,
  renderItem,
  emptyMessage,
  label,
  items,
  pick,
}: {
  label: string;
  items: string[];
  pick: (index: number) => void;
  onQuery?: (query: string) => void;
  renderItem?: (index: number) => ReactNode;
  emptyMessage?: string;
}) {
  const [query, set] = useState(""),
    [active, focus] = useState(0),
    [expanded, toggle] = useState(false);
  const id = useId();
  const matches = items
    .map((text, index) => ({ text, index }))
    .filter(
      (item) =>
        !!onQuery ||
        item.text.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, onQuery ? 24 : 12);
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
        maxLength={120}
        aria-expanded={expanded}
        aria-controls={id}
        aria-activedescendant={
          expanded && matches[active] ? id + active : undefined
        }
        value={query}
        onFocus={() => toggle(true)}
        onClick={() => toggle(true)}
        onBlur={() => {
          if (!onQuery) toggle(false);
        }}
        onChange={(e) => {
          set(e.target.value);
          onQuery?.(e.target.value);
          focus(0);
          toggle(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && expanded && !onQuery) {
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
            {renderItem ? renderItem(index) : text}
          </div>
        ))}
      </div>
      {expanded && !matches.length && (
        <p role="status">
          {emptyMessage ?? "No matches. Try a shorter search."}
        </p>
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

export function readableOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.35 ? "#14161f" : "#ffffff";
}
export function ColorPicker({
  value,
  onChange,
  presets,
}: {
  value: string;
  onChange: (color: string) => void;
  presets: string[];
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const [error, setError] = useState("");
  const custom = !presets.includes(value);
  function apply(raw: string) {
    const hex = raw.trim().startsWith("#") ? raw.trim() : "#" + raw.trim();
    if (!/^#[0-9a-f]{6}$/i.test(hex)) {
      setError("Enter a HEX color like #4C2FB3.");
      return;
    }
    setError("");
    setText(hex.toLowerCase());
    onChange(hex.toLowerCase());
  }
  return (
    <div className="bk-swatches">
      {presets.map((c) => (
        <button
          key={c}
          type="button"
          className="bk-swatch"
          aria-label={"Brand color " + c}
          aria-pressed={value === c}
          style={{ backgroundColor: c, color: readableOn(c) }}
          onClick={() => {
            onChange(c);
            setText(c);
            setError("");
          }}
        >
          {value === c ? "✓" : ""}
        </button>
      ))}
      <span className="bk-custom-wrap">
        <button
          type="button"
          className="bk-swatch bk-swatch-custom"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-pressed={custom}
          style={
            custom
              ? { backgroundColor: value, color: readableOn(value) }
              : undefined
          }
          onClick={() => setOpen(!open)}
        >
          {custom ? "✓" : "+"}
        </button>
        <small>Custom</small>
        {open && (
          <div
            className="bk-color-pop"
            role="dialog"
            aria-label="Custom brand color"
          >
            <label>
              Pick a color
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#4c2fb3"}
                onChange={(e) => apply(e.target.value)}
              />
            </label>
            <label>
              HEX
              <input
                value={text}
                maxLength={7}
                aria-invalid={!!error}
                aria-describedby={error ? "bk-color-error" : undefined}
                onChange={(e) => {
                  setText(e.target.value);
                  if (e.target.value.length >= 7) apply(e.target.value);
                }}
                onBlur={() => apply(text)}
              />
            </label>
            {error && (
              <p id="bk-color-error" role="alert">
                {error}
              </p>
            )}
            <Button variant="outline" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        )}
      </span>
    </div>
  );
}

export function SectionSwitch({
  badge,
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  badge?: { option: string; text: string };
  onChange: (value: string) => void;
}) {
  return (
    <div className="section-switch" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {option}
          {badge?.option === option && (
            <span className="switch-badge">{badge.text}</span>
          )}
        </button>
      ))}
    </div>
  );
}
