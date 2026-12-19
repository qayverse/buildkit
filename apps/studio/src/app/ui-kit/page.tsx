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
        <section className="kit-wide">
          <h2>Benchmark compositions</h2>
          <p>The visual quality bar for every product screen. One primary action per context, status as badge, metadata quiet.</p>
          <div className="kit-comp-grid">
            <article className="bk-card kit-tool">
              <div className="kit-tool-top"><span className="bk-badge published">Published</span><small>Updated 2h ago</small></div>
              <h3>Wedding quote calculator</h3>
              <p>Instant estimate for venue inquiries, leads to WhatsApp.</p>
              <div className="kit-meta"><span>128 views</span><span>14 leads</span></div>
              <div className="bk-line"><Button variant="outline">Edit tool</Button><Button variant="quiet">Test</Button></div>
            </article>
            <article className="bk-card">
              <div className="kit-tool-top"><span className="bk-badge draft">Draft</span><small>Version 3</small></div>
              <h3>Release readiness</h3>
              <p>Approve the reviewed version, then publish. Live prices never change from a draft.</p>
              <div className="bk-line"><Button>Approve this version</Button><Button variant="outline" disabled>Publish</Button></div>
            </article>
            <article className="bk-card">
              <h3>Builder questions</h3>
              <button className="bk-question-row" aria-pressed="true">How many guests?</button>
              <button className="bk-question-row" aria-pressed="false">Menu selection</button>
              <button className="bk-question-row" aria-pressed="false">Hall booking</button>
              <div className="bk-line"><Button variant="quiet">Undo</Button><Button variant="quiet">Redo</Button><Button variant="outline">Save version</Button></div>
            </article>
            <article className="bk-card">
              <h3>Typography hierarchy</h3>
              <p className="kit-type-1">Page title 30 / 700</p>
              <p className="kit-type-2">Section heading 20 / 650</p>
              <p>Body 14, muted for support text. Numbers stay tabular: Rs. 1,065,000.</p>
              <nav className="bk-tabs" aria-label="Benchmark tabs"><a href="#kit" aria-current="page">Overview</a><a href="#kit">Tools</a><a href="#kit">Leads</a><a href="#kit">Settings</a></nav>
            </article>
          </div>
        </section>
      </article>
      <Toast message={message} dismiss={() => say("")} />
    </main>
  );
}
