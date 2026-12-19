import { Dropdown } from "../dropdown";
import { useState } from "react";
import Link from "next/link";
import type { Tool, Workspace } from "../model";
export function RateBinding({
  tool,
  data,
  save,
}: {
  tool: Tool;
  data: Workspace;
  save: (d: Workspace) => boolean;
}) {
  const [selected, choose] = useState(""),
    [confirmed, confirm] = useState(false);
  const options = (data.rateCards ?? [])
    .flatMap((c) =>
      c.versions[0].rows.map((row, index) => ({
        key: c.id + ":" + index,
        card: c,
        version: c.versions[0],
        row,
      })),
    )
    .filter((o) => o.version.currency === (tool.currency ?? "USD"));
  const selectedRate = options.find((o) => o.key === selected);
  if (tool.archived || tool.rules || tool.template === 3 || tool.template === 4)
    return null;
  return (
    <section className="panel lib-card">
      <h2>Rate-card connection</h2>
      <p>
        {tool.rateSource
          ? "Linked to " +
            (data.rateCards ?? []).find((c) => c.id === tool.rateSource?.card)
              ?.name
          : "Use an approved rate from your library."}
      </p>
      <Link href="/resources">Open rate-card library</Link>
      <Dropdown
        label="Approved rate"
        value={selected}
        options={[
          { value: "", label: "Choose a rate" },
          ...options.map((o) => ({
            value: o.key,
            label: o.card.name + " · " + o.row.name,
          })),
        ]}
        onChange={(value) => {
          choose(value);
          confirm(false);
        }}
      />
      {selectedRate && (
        <>
          <p>
            Rate {tool.rate} → {selectedRate.row.rate} · Fee {tool.fee} →{" "}
            {selectedRate.row.fee}
          </p>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => confirm(e.target.checked)}
            />
            Apply these reviewed rates to this draft.
          </label>
          <button
            disabled={!confirmed}
            onClick={() => {
              const o = selectedRate;
              const updated = {
                ...tool,
                rate: o.row.rate,
                fee: o.row.fee,
                rateSource: {
                  card: o.card.id,
                  version: o.version.id,
                  row: o.row.name,
                },
                savedAt: new Date().toISOString(),
                history: [
                  {
                    name: tool.name,
                    rate: tool.rate,
                    fee: tool.fee,
                    at: tool.savedAt ?? "",
                  },
                  ...(tool.history ?? []),
                ],
              };
              if (
                save({
                  ...data,
                  tools: data.tools.map((t) =>
                    t.id === tool.id ? updated : t,
                  ),
                })
              ) {
                choose("");
                confirm(false);
              }
            }}
          >
            Link and apply rates
          </button>
        </>
      )}
      {tool.rateSource && (
        <button
          onClick={() =>
            save({
              ...data,
              tools: data.tools.map((t) =>
                t.id === tool.id ? { ...t, rateSource: undefined } : t,
              ),
            })
          }
        >
          Unlink rate card
        </button>
      )}
    </section>
  );
}
