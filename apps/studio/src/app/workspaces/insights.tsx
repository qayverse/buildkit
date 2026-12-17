"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  CheckCheck,
  ArrowUpRight,
  Layers,
  FileCheck2,
  Clock3,
  ChevronRight,
} from "lucide-react";
import { Button, Overlay } from "../controls";
import { Dropdown } from "../dropdown";
import "./dashboard.css";

export type Entry = {
  id: string;
  name: string;
  updated: string;
  done: boolean;
  open: () => void;
};
const day = 86400000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const label = (key: string) =>
  new Date(key).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const periods = ["Last 30 days", "Last 7 days", "Last 90 days", "Custom range"];
function useToday() {
  const [today, set] = useState(() => iso(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => set(iso(Date.now())), 60000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
export function Feed({
  rows,
  empty = "No activity in this period.",
}: {
  rows: Entry[];
  empty?: string;
}) {
  return rows.length ? (
    <ul className="db-feed">
      {rows.map((r) => (
        <li key={r.id}>
          <button onClick={r.open}>
            <i>{r.done ? <FileCheck2 /> : <Clock3 />}</i>
            <span>
              {r.name}
              <small>
                {r.done ? "Draft saved" : "Setup in progress"} ·{" "}
                {r.updated ? label(r.updated) : "Date unknown"}
              </small>
            </span>
            <ChevronRight />
          </button>
        </li>
      ))}
    </ul>
  ) : (
    <p className="db-empty">{empty}</p>
  );
}
export function Notifications({
  scope,
  rows,
}: {
  scope: string;
  rows: Entry[];
}) {
  const key = "buildkit.read.v1." + scope;
  const dialog = useRef<HTMLDialogElement>(null);

  const [read, set] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved))
        return saved.filter((v) => typeof v === "string");
    } catch {
      return [];
    }
    return [];
  });
  const [warning, warn] = useState(false);
  const ids = rows.map((r) => r.id + "." + r.updated);
  const unread = ids.filter((id) => !read.includes(id)).length;
  return (
    <>
      <button
        className="db-bell"
        aria-label={"Notifications, " + unread + " unread"}
        onClick={() => dialog.current?.showModal()}
      >
        <Bell />
        {unread > 0 && <span>{unread}</span>}
      </button>
      <Overlay title="notifications" panel={dialog}>
        <h2>Notifications</h2>
        <p>{unread ? unread + " unread updates" : "You’re up to date."}</p>
        {unread > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              set(ids);
              try {
                sessionStorage.setItem(key, JSON.stringify(ids));
              } catch {
                warn(true);
              }
            }}
          >
            <CheckCheck />
            Mark all as read
          </Button>
        )}
        {warning && (
          <p role="status">Read status lasts until you leave this page.</p>
        )}
        <Feed
          rows={rows.map((r) => ({
            ...r,
            open: () => {
              dialog.current?.close();
              r.open();
            },
          }))}
          empty="Updates will appear when you save a setup or draft."
        />
      </Overlay>
    </>
  );
}

export function Insights({
  rows,
  shared = false,
}: {
  rows: Entry[];
  shared?: boolean;
}) {
  const today = useToday();
  const [period, select] = useState(periods[0]);
  const [start, from] = useState(() => iso(Date.parse(today) - 6 * day));
  const [end, to] = useState(today);
  const [metric, pick] = useState(0);
  const [bucket, focus] = useState<number>();
  const custom = period === periods[3];
  const first = custom
    ? start
    : iso(Date.parse(today) - (Number(period.split(" ")[1]) - 1) * day);
  const last = custom ? end : today;
  const days = (Date.parse(last) - Date.parse(first)) / day + 1;
  const invalid =
    !first ||
    !last ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 366 ||
    last > today ||
    first.length !== 10 ||
    last.length !== 10;
  const filtered = rows.filter(
    (r) => r.updated >= first && r.updated.slice(0, 10) <= last,
  );
  const groups = [
    filtered,
    filtered.filter((r) => r.done),
    filtered.filter((r) => !r.done),
  ];
  const titles = ["Setups updated", "Drafts saved", "In progress"];
  const width = Math.ceil(days / 31);
  const bins = Array.from(
    { length: invalid ? 0 : Math.ceil(days / width) },
    (_, i) => {
      const a = iso(Date.parse(first) + i * width * day),
        b = iso(Math.min(Date.parse(last), Date.parse(a) + (width - 1) * day));
      return {
        label: label(a) + (a === b ? "" : " – " + label(b)),
        items: groups[metric].filter(
          (r) => r.updated.slice(0, 10) >= a && r.updated.slice(0, 10) <= b,
        ),
      };
    },
  );
  const peak = Math.max(1, ...bins.map((b) => b.items.length));
  const active = bucket === undefined ? undefined : bins[bucket];
  return (
    <section className="db-report" aria-label="Setup performance">
      <div className="heading">
        <h2>Performance</h2>
        <Dropdown
          compact
          icon={CalendarDays}
          label="Reporting period"
          options={periods}
          value={period}
          onChange={(v) => {
            select(v);
            focus(undefined);
          }}
        />
      </div>
      {custom && (
        <div className="db-dates">
          <label>
            Start date
            <input
              type="date"
              max={today}
              value={start}
              onChange={(e) => {
                from(e.target.value);
                focus(undefined);
              }}
            />
          </label>
          <label>
            End date
            <input
              type="date"
              min={start}
              max={today}
              value={end}
              onChange={(e) => {
                to(e.target.value);
                focus(undefined);
              }}
            />
          </label>
        </div>
      )}
      {invalid ? (
        <p role="alert">
          Choose one to 366 days in order, ending today or earlier.
        </p>
      ) : (
        <>
          <div className="db-cards">
            {titles.map((title, i) => {
              const Icon = [Layers, FileCheck2, Clock3][i];
              return (
                <button
                  key={title}
                  className="panel"
                  aria-pressed={metric === i}
                  onClick={() => {
                    pick(i);
                    focus(undefined);
                  }}
                >
                  <i>
                    <Icon />
                  </i>
                  <span>
                    {title}
                    <strong>{groups[i].length}</strong>
                  </span>
                  <ArrowUpRight />
                </button>
              );
            })}
          </div>
          <div className="panel db-chart">
            <div className="heading">
              <h2>{titles[metric]}</h2>
              <small>
                {label(first)} – {label(last)} · UTC
              </small>
            </div>
            {groups[metric].length ? (
              <>
                <div className="db-bars">
                  {bins.map((b, i) => (
                    <button
                      key={b.label}
                      aria-label={b.label + ", " + b.items.length + " updates"}
                      title={b.label + " · " + b.items.length}
                      aria-pressed={bucket === i}
                      onClick={() => focus(bucket === i ? undefined : i)}
                    >
                      <span>{b.items.length || ""}</span>
                      <div
                        style={{
                          height:
                            Math.max(3, (75 * b.items.length) / peak) + "%",
                        }}
                      />
                    </button>
                  ))}
                </div>
                <div className="db-axis">
                  <small>{label(first)}</small>
                  <small>
                    {width === 1 ? "Daily" : width + "-day intervals"}
                  </small>
                  <small>{label(last)}</small>
                </div>
              </>
            ) : (
              <p className="db-empty">
                No updates here yet. Try another period or save a draft.
              </p>
            )}
            <p>
              Latest update per setup
              {shared
                ? " · Up to 20 recent records"
                : " · Dated local records only"}
            </p>
            {active && (
              <div aria-live="polite">
                <div className="heading">
                  <b>{active.label}</b>
                  <button onClick={() => focus(undefined)}>
                    Clear selection
                  </button>
                </div>
                <Feed rows={active.items} />
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
