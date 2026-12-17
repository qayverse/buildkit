"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Plus } from "lucide-react";
import { Brand } from "../shared";
import {
  Button,
  Field,
  SearchPicker,
  Skeleton,
  State,
  Toast,
  ConfirmDelete,
  DataTable,
} from "../controls";
import { templates } from "../model";
import { Dropdown } from "../dropdown";
import { DateRange, FilePicker } from "./inputs";
import "./kit.css";
export default function Kit() {
  const [message, say] = useState(""),
    [mode, set] = useState("Empty"),
    [amount, change] = useState(""),
    [file, size] = useState(0);
  return (
    <main className="kit">
      <header>
        <Brand />
        <Link href="/">
          <ArrowLeft />
          Workspace
        </Link>
      </header>
      <article>
        <div className="hero">
          <small>STUDIO / UI-01</small>
          <h1>Design library</h1>
          <p>Try the controls with temporary data.</p>
          <Link className="primary" href="/onboarding">
            Try onboarding <ArrowRight />
          </Link>
        </div>
        <div className="kit-grid">
          <section>
            <h2>Actions & feedback</h2>
            <p>Check the action before making a change.</p>
            <div className="bk-line">
              <Button onClick={() => say("Sample saved for this preview.")}>
                <Check />
                Save
              </Button>
              <Button variant="outline" onClick={() => say("Preview created.")}>
                <Plus />
                New
              </Button>
              <ConfirmDelete
                name="Example"
                onDelete={() => say("Deletion confirmed in this preview.")}
              />
            </div>
            <Field
              label="Quantity"
              placeholder="100"
              inputMode="numeric"
              value={amount}
              onChange={(e) => change(e.target.value)}
              error={
                amount && !/^[1-9]\d{0,5}$/.test(amount)
                  ? "Enter a whole number from 1 to 999,999."
                  : undefined
              }
            />
          </section>
          <section>
            <h2>Reporting period</h2>
            <p>Choose an inclusive date range.</p>
            <DateRange apply={(a, b) => say(a + " – " + b)} />
          </section>
          <section>
            <h2>Document selection</h2>
            <p>Files stay on this device. No upload or parsing.</p>
            <FilePicker onChange={(f) => size(f?.size ?? 0)} />
            <small role="status">
              {file ? file.toLocaleString("en-US") + " bytes selected" : ""}
            </small>
          </section>
          <section>
            <h2>Workspace states</h2>
            <Dropdown
              label="Display"
              value={mode}
              options={["Empty", "Loading", "Error", "Ready"]}
              onChange={set}
            />
            {mode === "Loading" ? (
              <Skeleton />
            ) : mode === "Ready" ? (
              <p role="status">Workspace ready.</p>
            ) : (
              <State
                failed={mode === "Error"}
                title={mode === "Error" ? "Unable to load" : "No tools yet"}
                detail="Example workspace"
              >
                <Button variant="outline" onClick={() => set("Ready")}>
                  {mode === "Error" ? "Retry" : "Start"}
                </Button>
              </State>
            )}
          </section>
          <section>
            <h2>Template search</h2>
            <p>Type a name or use the arrow keys.</p>
            <SearchPicker
              items={templates.map((t) => t.title)}
              label="Find a template"
              pick={(i) => say(templates[i].title)}
            />
          </section>
          <section>
            <h2>Template library</h2>
            <DataTable
              name="Templates"
              rows={templates}
              rowKey={(t) => t.title}
              size={3}
              columns={[
                { label: "Template", cell: (t) => t.title },
                { label: "Goal", cell: (t) => t.goal },
              ]}
            />
          </section>
        </div>
      </article>
      <Toast message={message} dismiss={() => say("")} />
    </main>
  );
}
