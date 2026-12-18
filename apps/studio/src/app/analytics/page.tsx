"use client";
import { useState } from "react";
import Link from "next/link";
import { Brand, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { readEvents, readLeads, type Event } from "../leads/data";
import "../library/library.css";
import "../leads/studio.css";

const stages = ["view", "start", "calculate", "submit"] as const;
export default function Analytics() {
  const { data, fallback } = useWorkspace();
  const [events] = useState<Event[]>(() => readEvents());
  const [days, setDays] = useState("30 days");
  const [tool, choose] = useState("All tools");
  const [bucket, select] = useState<string>();

  const [today] = useState(() => Date.now());
  if (!data) return fallback;
  const cutoff = today - Number(days.split(" ")[0]) * 86400000;
  const filtered = events.filter(
    (event) =>
      Date.parse(event.at) >= cutoff &&
      (tool === "All tools" || event.toolId === tool) &&
      data.tools.some((item) => item.id === event.toolId),
  );
  const sessions = new Map<string, Set<Event["action"]>>();
  for (const event of filtered) {
    const actions = sessions.get(event.session) ?? new Set<Event["action"]>();
    actions.add(event.action);
    sessions.set(event.session, actions);
  }
  const counts = stages.map(
    (stage) =>
      [...sessions.values()].filter((actions) => actions.has(stage)).length,
  );
  const daily = Array.from(
    { length: Number(days.split(" ")[0]) },
    (_, index) => {
      const date = new Date(
        today - (Number(days.split(" ")[0]) - 1 - index) * 86400000,
      )
        .toISOString()
        .slice(0, 10);
      return {
        date,
        value: new Set(
          filtered
            .filter(
              (event) =>
                event.action === "view" && event.at.slice(0, 10) === date,
            )
            .map((event) => event.session),
        ).size,
      };
    },
  );
  const max = Math.max(1, ...daily.map((entry) => entry.value));
  const leads = readLeads().filter(
    (lead) =>
      data.tools.some((item) => item.id === lead.toolId) &&
      Date.parse(lead.at) >= cutoff,
  );
  const breakdown = (field: "source" | "device") =>
    Object.entries(
      filtered
        .filter((event) => event.action === "view")
        .reduce<Record<string, number>>((result, event) => {
          const name = event[field] || "unknown";
          result[name] = (result[name] ?? 0) + 1;
          return result;
        }, {}),
    );
  return (
    <main className="lib analytics">
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/leads">Leads</Link>
      </nav>
      <div className="lib-head">
        <div>
          <small>Customer journeys</small>
          <h1>Analytics</h1>
          <p>Activity recorded by previews on this device.</p>
        </div>
        <div className="lib-filters">
          <Dropdown
            label="Period"
            value={days}
            options={["7 days", "30 days", "90 days"]}
            onChange={(value) => {
              setDays(value);
              select(undefined);
            }}
          />
          <Dropdown
            label="Tool"
            value={tool}
            options={["All tools", ...data.tools.map((item) => item.id)]}
            onChange={(value) => {
              choose(value);
              select(undefined);
            }}
          />
        </div>
      </div>
      <div className="lead-stats">
        <div className="panel">
          <small>Views</small>
          <strong>{counts[0]}</strong>
        </div>
        <div className="panel">
          <small>Calculations</small>
          <strong>{counts[2]}</strong>
        </div>
        <div className="panel">
          <small>Requests</small>
          <strong>{leads.length}</strong>
        </div>
        <div className="panel">
          <small>Conversion</small>
          <strong>
            {counts[0] ? Math.round((counts[3] / counts[0]) * 100) : 0}%
          </strong>
        </div>
      </div>
      <section className="panel">
        <h2>Views over time</h2>
        <div className="chart">
          {daily.map((entry) => (
            <button
              key={entry.date}
              style={{ height: Math.max(3, (entry.value / max) * 100) + "%" }}
              aria-label={entry.date + ", " + entry.value + " views"}
              onClick={() => select(entry.date)}
            />
          ))}
        </div>
        <p aria-live="polite">
          {bucket
            ? bucket +
              " · " +
              daily.find((entry) => entry.date === bucket)?.value +
              " views"
            : "Select a day to inspect its views."}
        </p>
      </section>
      <div className="breakdown">
        <section className="panel">
          <h2>Journey funnel</h2>
          <div className="funnel">
            {stages.map((stage, index) => (
              <button key={stage} onClick={() => select(stage)}>
                {stage}
                <strong>{counts[index]}</strong>
              </button>
            ))}
          </div>
          <p>
            {bucket && stages.includes(bucket as (typeof stages)[number])
              ? bucket +
                " reached by " +
                counts[stages.indexOf(bucket as (typeof stages)[number])] +
                " sessions"
              : "Each stage counts a session once."}
          </p>
        </section>
        <section className="panel">
          <h2>Traffic sources</h2>
          {breakdown("source").map(([name, count]) => (
            <p key={name}>
              {name} · {count}
            </p>
          ))}
          {!filtered.length && <p>No activity in this period.</p>}
        </section>
        <section className="panel">
          <h2>Devices</h2>
          {breakdown("device").map(([name, count]) => (
            <p key={name}>
              {name} · {count}
            </p>
          ))}
          <h2>Geography</h2>
          <p>Available when geographic analytics are connected.</p>
        </section>
      </div>
      <section className="panel">
        <h2>Tool performance</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Tool</th>
                <th>Views</th>
                <th>Calculations</th>
                <th>Requests</th>
              </tr>
            </thead>
            <tbody>
              {data.tools.map((item) => {
                const own = filtered.filter(
                  (event) => event.toolId === item.id,
                );
                return (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>
                      {
                        new Set(
                          own
                            .filter((event) => event.action === "view")
                            .map((event) => event.session),
                        ).size
                      }
                    </td>
                    <td>
                      {
                        new Set(
                          own
                            .filter((event) => event.action === "calculate")
                            .map((event) => event.session),
                        ).size
                      }
                    </td>
                    <td>
                      {leads.filter((lead) => lead.toolId === item.id).length}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="lead-note">
        Events reflect local preview journeys. Hosted analytics and geographic
        reporting require the analytics service.
      </p>
    </main>
  );
}
