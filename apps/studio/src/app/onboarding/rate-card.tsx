import { useRef, useState } from "react";
import { FilePicker } from "../ui-kit/inputs";
import { Button } from "../controls";
import { rates, type Setup } from "./discovery";
import "../ui-kit/kit.css";

export function RateCard({
  s,
  edit,
  busy,
}: {
  s: Setup;
  edit: (v: Partial<Setup>) => void;
  busy: (b: boolean) => void;
}) {
  const [error, warn] = useState("");
  const sequence = useRef(0);
  async function select(file: File | null) {
    const id = ++sequence.current;
    warn("");
    busy(false);
    if (!file) return;
    if (!/\.csv$/i.test(file.name) || file.size > 65536)
      return warn("Choose a CSV under 64 KB.");
    busy(true);
    try {
      const rows = rates(await file.text());
      if (id === sequence.current)
        edit({ source: file.name.slice(0, 100), rows, row: -1 });
    } catch (e) {
      if (id === sequence.current)
        warn(e instanceof Error ? e.message : "Couldn’t read this file.");
    } finally {
      if (id === sequence.current) busy(false);
    }
  }
  return (
    <div className="ob-import">
      {s.rows.length ? (
        <>
          <div className="ob-nav">
            <strong>{s.source}</strong>
            <Button
              variant="outline"
              onClick={() =>
                edit({ source: "", rows: [], row: -1, rate: "", fee: "0" })
              }
            >
              Remove card
            </Button>
          </div>
          <p>
            Choose one row to fill your rate and fee in {s.currency}. Review
            both before saving.
          </p>
          <div className="ob-rates">
            {s.rows.map(([label, rate, fee], i) => (
              <button
                type="button"
                className="ob-row"
                aria-pressed={s.row === i}
                key={label}
                onClick={() => edit({ row: i, rate, fee })}
              >
                <strong>{label}</strong>
                <span>
                  {rate} / unit · {fee} fee
                </span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <details>
          <summary>Import a CSV rate card</summary>
          <p>
            Use up to 100 rows with the header <code>name,rate,fee</code>. Only
            the reviewed data is saved.
          </p>
          <a
            download="rates.csv"
            href="data:text/csv;charset=utf-8,name%2Crate%2Cfee%0AStandard%2C2.50%2C0"
          >
            Download CSV template
          </a>
          <FilePicker csvOnly onChange={select} />
          {error && <p role="alert">{error}</p>}
        </details>
      )}
    </div>
  );
}
