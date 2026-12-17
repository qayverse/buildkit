import { useState, type DragEvent } from "react";
import { FileUp, X } from "lucide-react";
import { Field, Button } from "../controls";
export function DateRange({
  apply,
}: {
  apply: (from: string, to: string) => void;
}) {
  const [from, start] = useState(""),
    [to, end] = useState("");
  const invalid = Boolean(from && to && from > to);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (from && to && !invalid) apply(from, to);
      }}
    >
      <div className="bk-dates">
        <Field
          label="Start date"
          type="date"
          required
          value={from}
          onChange={(e) => start(e.target.value)}
        />
        <Field
          label="End date"
          type="date"
          required
          value={to}
          error={invalid ? "Choose a date on or after the start." : undefined}
          onChange={(e) => end(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={invalid || !from || !to}>
        Apply dates
      </Button>
    </form>
  );
}
export function FilePicker({
  csvOnly = false,
  onChange,
}: {
  csvOnly?: boolean;
  onChange: (file: File | null) => void;
}) {
  const [name, set] = useState(""),
    [error, fail] = useState(""),
    [over, hover] = useState(false);
  function choose(files: FileList | null) {
    const file = files?.item(0);
    const message = !files
      ? ""
      : files.length !== 1
        ? "Choose one file."
        : !file || !file.size
          ? "Choose a nonempty file."
          : csvOnly && (!/\.csv$/i.test(file.name) || file.size > 65536)
            ? "Choose a CSV up to 64 KB."
            : file.size > 20 * 1024 * 1024
              ? "Maximum file size is 20 MB."
              : !/[.](pdf|xlsx|csv)$/i.test(file.name)
                ? "Choose a PDF, XLSX or CSV file."
                : "";
    const selected = message ? null : (file ?? null);
    set(selected?.name ?? "");
    fail(message);
    onChange(selected);
  }
  function drop(event: DragEvent) {
    event.preventDefault();
    hover(false);
    choose(event.dataTransfer.files);
  }
  return (
    <>
      <label
        className="bk-file"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          hover(true);
        }}
        onDragLeave={() => hover(false)}
        onDrop={drop}
      >
        <input
          type="file"
          aria-label="Choose document"
          accept={csvOnly ? ".csv" : ".pdf,.xlsx,.csv"}
          onChange={(e) => {
            if (e.target.files?.length) choose(e.target.files);
            e.target.value = "";
          }}
        />
        <FileUp />
        <b>{name || "Drop a file or browse"}</b>
        <small>
          {csvOnly ? "CSV · Up to 64 KB" : "PDF, XLSX or CSV · Up to 20 MB"}
        </small>
      </label>
      {error && <p role="alert">{error}</p>}
      {name && (
        <Button variant="quiet" onClick={() => choose(null)}>
          <X />
          Remove file
        </Button>
      )}
    </>
  );
}
