"use client";
import { useWorkspaceRefresh } from "../workspaces/refresh";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import Link from "next/link";
import { useFeedback } from "../feedback";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  CloudCheck,
  Sparkles,
  Building2,
  Target,
  Palette,
  ReceiptText,
  Layers,
  ClipboardCheck,
  Globe,
  Mail,
} from "lucide-react";
import { Brand, Test } from "../shared";
import { Field, Button, Skeleton, ColorPicker, readableOn } from "../controls";
import { Dropdown } from "../dropdown";
import { templates } from "../model";
import {
  channels,
  models,
  steps,
  objectives,
  industries,
  colors,
  countries,
  countryName,
  zones,
  currencies,
  rank,
  choose,
  draft,
  question,
  priced,
  charging,
  issue,
  type Setup,
} from "./discovery";
import { WorkspaceAccess, type Access } from "../workspaces/access";
import { load, persist, api, reason, type RecordState } from "./store";
import { RateCard } from "./rate-card";

const icons = [
  Sparkles,
  Building2,
  Target,
  Layers,
  Palette,
  ReceiptText,
  ClipboardCheck,
];
const headings = [
  "Let’s build your first tool",
  "Tell us about your business",
  "What do your customers need?",
  "Choose a starting point",
  "Make it yours",
  "Set the rules",
  "Test your tool",
];
const notes = [
  "Turn a customer question into a tool they can use. We’ll suggest a template and help you test it before you save.",
  "We’ll use these details to suggest a template and format prices.",
  "Pick the main question you want your tool to answer.",
  "Choose a suggestion or explore every template. You can go back to change your answers.",
  "Give the tool a name and see how it looks with your branding.",
  "Enter the values for your first draft. You can test them on the next step.",
  "Check the details and try different inputs. Saving a draft won’t publish it.",
];
type JourneyProps = { workspace: string; session: string | null };
export function Journey(props: JourneyProps) {
  return (
    <WorkspaceAccess require="editTools">
      {(access) => <SetupJourney {...props} access={access} />}
    </WorkspaceAccess>
  );
}
function SetupJourney({
  workspace,
  session,
  access,
}: JourneyProps & { access: Access }) {
  const [s, set] = useState<Setup>(),
    [order, sort] = useState<string[]>(),
    [error, warn] = useState(""),
    [failure, stop] = useState(""),
    [all, expand] = useState(false),
    [busy, wait] = useState(false),
    [reading, read] = useState(false),
    [dirty, mark] = useState(false),
    [exampleQty, setExampleQty] = useState("10");
  const saved = useRef<RecordState | null>(null),
    title = useRef<HTMLHeadingElement>(null),
    chain = useRef(Promise.resolve()),
    blocked = useRef(false),
    cancelling = useRef(false),
    reached = useRef(0);
  const [refreshKey, refresh] = useState(0);
  useWorkspaceRefresh(() => {
    if (dirty || busy || reading) {
      warn("Finish saving your changes before refreshing.");
      return;
    }
    if (saved.current || session) {
      stop("");
      refresh((n) => n + 1);
    }
  });
  const destination = workspace
    ? "/workspaces?workspace=" + encodeURIComponent(workspace)
    : "/";
  useEffect(() => {
    let active = true;
    if (access.businessReady && !session) {
      location.replace(`/workspaces/tools?workspace=${workspace}&library=1`);
      return;
    }
    load(workspace, refreshKey ? (saved.current?.id ?? session) : session)
      .then((record) => {
        if (active) {
          saved.current = record;
          reached.current = record.setup.step;
          const requested = Number(
            new URLSearchParams(location.search).get("step") ??
              record.setup.step,
          );
          set(
            Number.isInteger(requested) &&
              requested >= 0 &&
              requested <= record.setup.step
              ? { ...record.setup, step: requested }
              : record.setup,
          );
          sort(record.order);
        }
      })
      .catch((e) => {
        if (active) stop(reason(e));
      });
    return () => {
      active = false;
    };
  }, [workspace, session, access.businessReady, refreshKey]);
  useEffect(() => {
    function back() {
      const step = Number(new URLSearchParams(location.search).get("step"));
      if (Number.isInteger(step) && step >= 0 && step <= reached.current) {
        set((current) => (current ? { ...current, step } : current));
        mark(true);
      }
    }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const step = s?.step;
  useLayoutEffect(() => {
    if (step !== undefined) {
      title.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [step]);
  const store = useCallback(
    (next: Setup, finish = false) => {
      chain.current = chain.current
        .then(async () => {
          if (!saved.current || blocked.current) return;
          if (saved.current.setup !== next || finish) {
            const record = await persist(
              workspace,
              saved.current,
              next,
              finish,
            );
            saved.current = { ...record, setup: next };
            sort(record.order);
          }
        })
        .catch((e) => {
          blocked.current = true;
          stop(reason(e));
        });
      return chain.current;
    },
    [workspace],
  );
  useEffect(() => {
    if (!s || !dirty || busy || failure) return;
    let active = true;
    const timer = setTimeout(
      () => {
        store(s).then(() => {
          if (active && !blocked.current) mark(false);
        });
      },
      workspace ? 600 : 0,
    );
    function protect(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", protect);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("beforeunload", protect);
    };
  }, [s, dirty, busy, failure, workspace, store]);
  function edit(change: Partial<Setup>) {
    if (s) {
      warn("");
      set({ ...s, ...change });
      mark(true);
    }
  }
  async function go(target: number, exit = false) {
    if (!s || busy || reading) return;
    if (target > s.step && !exit) {
      for (let i = 1; i <= s.step; i++) {
        const message = issue(s, i);
        if (message) {
          warn(message);
          return;
        }
      }
    }
    wait(true);
    warn("");
    const finish = target === steps.length;
    const next = finish || exit ? s : { ...s, step: target };
    if (next.step || dirty || saved.current?.revision)
      await store(next, finish);
    if (!blocked.current) {
      mark(false);
      if (finish || exit) {
        location.assign(finish && !workspace ? "/?created=1" : destination);
        return;
      }
      reached.current = Math.max(reached.current, target);
      const url = new URL(location.href);
      url.searchParams.set("step", String(target));
      history.pushState(null, "", url);
      set(next);
      expand(false);
    }
    wait(false);
  }
  const { confirm: ask } = useFeedback();
  async function abandon(fresh: boolean) {
    if (busy || reading || cancelling.current) return;
    if (
      !(await ask({
        title: fresh ? "Start fresh?" : "Cancel setup?",
        label: fresh ? "Start fresh" : "Cancel setup",
        danger: true,
        description: fresh
          ? "Start fresh? This unfinished setup will be cancelled. Existing tools and your business profile are preserved."
          : "Cancel this setup? Its saved session will be marked cancelled. Existing tools and your business profile are preserved.",
      }))
    )
      return;
    cancelling.current = true;
    wait(true);
    await chain.current;
    if (blocked.current) {
      cancelling.current = false;
      wait(false);
      return;
    }
    try {
      const record = saved.current;
      if (record?.id)
        await api(
          `/${workspace}/discovery-sessions/${record.id}`,
          "PATCH",
          { status: "abandoned", answers: { studio: record.setup } },
          record.revision,
        );
      mark(false);
      location.assign(
        fresh ? `/onboarding?workspace=${workspace}` : destination,
      );
    } catch (e) {
      blocked.current = true;
      stop(reason(e));
      cancelling.current = false;
      wait(false);
    }
  }
  if (failure)
    return (
      <main className="ob">
        <div className="ob-directory">
          <Brand />
          <h1>Setup paused</h1>
          <p role="alert">{failure}</p>
          <div className="ob-nav">
            <Link href={workspace ? "/workspaces" : "/"}>Leave setup</Link>
            <Button onClick={() => location.reload()}>
              Reload saved version
            </Button>
          </div>
          {workspace && <Link href="/sign-in">Sign in</Link>}
        </div>
      </main>
    );
  if (!s)
    return (
      <main className="ob">
        <div className="ob-directory">
          <Skeleton />
        </div>
      </main>
    );
  const n = s.step,
    t = templates[s.template],
    q = question(s);
  const ranked = rank(s, workspace ? order : undefined);
  const money = charging(s);
  return (
    <main className="ob">
      <div className="ob-top">
        <Brand />
        <div className="ob-actions">
          <Button
            disabled={busy || reading}
            variant="quiet"
            onClick={() => go(n, true)}
          >
            {n ? "Save & exit" : "Exit setup"}
          </Button>
          <details className="ob-menu">
            <summary aria-label="More setup actions">•••</summary>
            <div className="ob-menu-panel">
              <button
                type="button"
                disabled={busy || reading}
                onClick={() => abandon(true)}
              >
                Start fresh
              </button>
              <button
                type="button"
                className="danger"
                disabled={busy || reading}
                onClick={() => abandon(false)}
              >
                Cancel setup
              </button>
            </div>
          </details>
        </div>
      </div>
      <div className="ob-frame">
        <aside className="ob-rail">
          <div className="ob-kicker">Workspace setup</div>
          <ol>
            {steps.map((label, i) => {
              const Icon = icons[i];
              return (
                <li key={label} aria-current={i === n ? "step" : undefined}>
                  <button
                    type="button"
                    disabled={i >= n || busy || reading}
                    onClick={() => go(i)}
                  >
                    <span>{i < n ? <Check /> : <Icon />}</span>
                    {label}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="ob-progress">
            <progress
              value={n + 1}
              max={steps.length}
              aria-label="Setup progress"
            />
          </div>
        </aside>
        <form
          className="ob-form"
          onSubmit={(e) => {
            e.preventDefault();
            void go(n + 1);
          }}
        >
          <div className="ob-meta">
            <span>
              Step {n + 1} of {steps.length}
            </span>
            <span role="status">
              <CloudCheck />
              {busy || dirty ? "Saving…" : "Workspace sync"}
            </span>
          </div>
          <h1 tabIndex={-1} ref={title}>
            {headings[n]}
          </h1>
          <p>{notes[n]}</p>
          <fieldset disabled={busy}>
            {n === 0 && (
              <>
                <div className="ob-scene">
                  <div>
                    <Layers />
                    <strong>{s.business || "Your business"}</strong>
                    <span>Interactive tools</span>
                  </div>
                </div>
                <div className="ob-benefits">
                  {[
                    "Personalized recommendations",
                    "Your branding and rates",
                    "A working draft to test",
                  ].map((x) => (
                    <span key={x}>
                      <Check />
                      {x}
                    </span>
                  ))}
                </div>
              </>
            )}
            {n === 1 && (
              <>
                <Field
                  autoComplete="organization"
                  label="Business name"
                  maxLength={60}
                  placeholder="Your business name"
                  value={s.business}
                  onChange={(e) => edit({ business: e.target.value })}
                />
                <Dropdown
                  label="Industry"
                  value={q?.[1] ?? "Select an industry"}
                  options={industries.map((x) => x[1])}
                  onChange={(label) =>
                    edit({
                      industry:
                        industries.find((x) => x[1] === label)?.[0] ?? "",
                      answer: "",
                      ...choose(-1),
                    })
                  }
                />
                <div className="ob-grid">
                  <Dropdown
                    label="Country"
                    icon={Globe}
                    value={countryName(s.country)}
                    options={countries.map(countryName).sort()}
                    onChange={(name) =>
                      edit({
                        country:
                          countries.find((id) => countryName(id) === name) ??
                          s.country,
                      })
                    }
                  />
                  <Dropdown
                    label="Currency"
                    value={s.currency}
                    options={currencies}
                    onChange={(currency) => edit({ currency, ...choose(-1) })}
                  />
                </div>
                <Dropdown
                  label="Time zone"
                  value={s.timezone}
                  options={zones}
                  onChange={(timezone) => edit({ timezone })}
                />
              </>
            )}
            {n === 2 && (
              <>
                <div className="ob-grid">
                  {objectives.map(([id, title, detail]) => (
                    <button
                      key={id}
                      className="ob-option"
                      type="button"
                      aria-pressed={id === s.goal}
                      onClick={() => {
                        if (id !== s.goal) edit({ goal: id, ...choose(-1) });
                      }}
                    >
                      <strong>{title}</strong>
                      <span>{detail}</span>
                    </button>
                  ))}
                </div>
                <div className="ob-question">
                  {q?.[2]}
                  <div>
                    {["Yes", "No"].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={s.answer === value}
                        onClick={() => edit({ answer: value })}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
                {priced(s) && (
                  <Dropdown
                    label="Pricing model"
                    options={models}
                    value={s.model}
                    onChange={(model) => edit({ model, ...choose(-1) })}
                  />
                )}
                <Dropdown
                  label="Preferred inquiry channel"
                  icon={Mail}
                  options={channels}
                  value={s.channel}
                  onChange={(channel) =>
                    edit({
                      channel,
                      phone: channel === channels[0] ? "" : s.phone,
                    })
                  }
                />
                {s.channel !== channels[0] && (
                  <Field
                    label="WhatsApp number"
                    type="tel"
                    placeholder="+923001234567"
                    maxLength={16}
                    value={s.phone}
                    onChange={(e) => edit({ phone: e.target.value })}
                  />
                )}
              </>
            )}
            {n === 3 && (
              <>
                {ranked
                  .slice(0, all ? undefined : 3)
                  .map(({ index, score, industryFit }, i) => {
                    const item = templates[index];
                    return (
                      <button
                        key={index}
                        className="ob-option ob-pick"
                        type="button"
                        aria-pressed={index === s.template}
                        onClick={() => {
                          if (s.template !== index) edit(choose(index));
                        }}
                      >
                        <item.icon />
                        <span>
                          <strong>{item.title}</strong>
                          {i === 0 && <small>Top pick</small>}
                          <span>
                            {item.why}{" "}
                            {industryFit
                              ? "Fits your industry."
                              : score >= 50
                                ? "Matches your objective."
                                : ""}
                          </span>
                        </span>
                        {s.template === index && <Check />}
                      </button>
                    );
                  })}
                {ranked.length === 0 && (
                  <p role="alert">
                    No matching templates. Go back and change your goal.
                  </p>
                )}
                {ranked.length > 3 && (
                  <button
                    type="button"
                    className="ob-inline"
                    onClick={() => expand(!all)}
                  >
                    {all ? "Show top picks" : "See all templates"}
                  </button>
                )}
              </>
            )}
            {n === 4 && (
              <>
                <Field
                  label="Tool name"
                  maxLength={64}
                  value={s.name}
                  onChange={(e) => edit({ name: e.target.value })}
                />
                <Field
                  label="Brand name"
                  maxLength={60}
                  placeholder={s.business}
                  value={s.brand}
                  onChange={(e) => edit({ brand: e.target.value })}
                />
                <strong>Brand color</strong>
                <ColorPicker
                  value={s.color}
                  presets={colors}
                  onChange={(color) => edit({ color })}
                />
                <div
                  className="bk-tabs"
                  role="group"
                  aria-label="Text color on brand color"
                >
                  {["auto", "light", "dark"].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-selected={s.textColor === mode}
                      onClick={() => edit({ textColor: mode })}
                    >
                      {mode === "auto"
                        ? "Auto text"
                        : mode === "light"
                          ? "Light text"
                          : "Dark text"}
                    </button>
                  ))}
                </div>
                <small>
                  Auto picks readable text for your brand color. Override it if
                  your brand needs light or dark text.
                </small>
                <div
                  className="ob-brand"
                  style={{
                    backgroundColor: s.color,
                    color:
                      s.textColor === "light"
                        ? "#ffffff"
                        : s.textColor === "dark"
                          ? "#14161f"
                          : readableOn(s.color),
                  }}
                >
                  <span>{s.brand.trim() || s.business}</span>
                  <strong>{s.name || t.title}</strong>
                </div>
              </>
            )}
            {n === 5 && (
              <>
                <h2>
                  {t.unit === "kg"
                    ? "Configure your shipping rates"
                    : "Set your " + t.title.toLowerCase() + " rates"}
                </h2>
                <p>
                  These are your real business rates. Customers see an estimate
                  from them, never your costs.
                </p>
                {money && s.template !== 6 && (
                  <RateCard s={s} edit={edit} busy={read} />
                )}
                <Field
                  label={
                    money
                      ? "Rate per " +
                        (t.unit === "kg"
                          ? "kilogram"
                          : t.unit === "copies"
                            ? "copy"
                            : t.unit.replace(/s$/, "")) +
                        " (" +
                        s.currency +
                        ")"
                      : s.template === 4
                        ? "Minimum order (items)"
                        : "Premium budget threshold (" + s.currency + ")"
                  }
                  hint={
                    money
                      ? "What you charge for each " +
                        (t.unit === "copies"
                          ? "copy"
                          : t.unit.replace(/s$/, "")) +
                        ". Example: 2.50 means " +
                        s.currency +
                        " 2.50 per " +
                        t.unit +
                        "."
                      : "Only this threshold is used."
                  }
                  placeholder="2.50"
                  maxLength={9}
                  inputMode="decimal"
                  value={s.rate}
                  onChange={(e) =>
                    edit({ rate: e.target.value, solarPricing: "" })
                  }
                />
                {money && (
                  <Field
                    label={
                      (s.template === 6
                        ? "Optional battery price ("
                        : "Fixed handling fee (") +
                      s.currency +
                      ")"
                    }
                    hint={
                      s.template === 6
                        ? "Only included when the customer selects backup."
                        : "Added once to every estimate. Enter 0 if you do not charge one."
                    }
                    placeholder="5.00"
                    inputMode="decimal"
                    maxLength={9}
                    value={s.fee}
                    onChange={(e) =>
                      edit({ fee: e.target.value, solarPricing: "" })
                    }
                  />
                )}
                {s.template === 6 && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={s.solarPricing === "bill-and-backup"}
                      onChange={(e) =>
                        edit({
                          solarPricing: e.target.checked
                            ? "bill-and-backup"
                            : "",
                        })
                      }
                    />
                    I checked both prices. This private demo uses a monthly bill
                    and optional backup. It cannot determine installation size
                    or be published.
                  </label>
                )}
                {money && s.template !== 6 && (
                  <section
                    className="bk-card ob-preview"
                    aria-label="Live calculation preview"
                  >
                    <div className="kit-tool-top">
                      <strong>Live preview</strong>
                      <span className="bk-badge draft">Example only</span>
                    </div>
                    <Field
                      label={"Example quantity (" + t.unit + ")"}
                      inputMode="decimal"
                      value={exampleQty}
                      onChange={(e) => setExampleQty(e.target.value)}
                    />
                    {(() => {
                      const q = Number(exampleQty),
                        r = Number(s.rate) || 0,
                        f = Number(s.fee) || 0;
                      if (
                        !s.rate ||
                        !s.fee ||
                        !Number.isFinite(q) ||
                        q < (s.template === 1 ? 10 : 1) ||
                        !Number.isFinite(r) ||
                        r <= 0 ||
                        !Number.isFinite(f) ||
                        f < 0
                      )
                        return (
                          <p role="status">
                            Enter valid rates and at least{" "}
                            {s.template === 1 ? 10 : 1} {t.unit}.
                          </p>
                        );
                      return (
                        <dl className="ob-breakdown">
                          <div>
                            <dt>
                              {q} {t.unit} × {s.currency} {r.toFixed(2)}/
                              {t.unit}
                            </dt>
                            <dd>
                              {s.currency} {(q * r).toFixed(2)}
                            </dd>
                          </div>
                          <div>
                            <dt>Fixed handling fee</dt>
                            <dd>
                              {s.currency} {f.toFixed(2)}
                            </dd>
                          </div>
                          <div className="total">
                            <dt>Estimated total</dt>
                            <dd>
                              {s.currency} {(q * r + f).toFixed(2)}
                            </dd>
                          </div>
                        </dl>
                      );
                    })()}
                    <small>Example values are never saved as your rates.</small>
                  </section>
                )}
              </>
            )}
            {n === 6 && (
              <>
                <div
                  className="ob-brand"
                  style={{
                    backgroundColor: s.color,
                    color:
                      s.textColor === "light"
                        ? "#ffffff"
                        : s.textColor === "dark"
                          ? "#14161f"
                          : readableOn(s.color),
                  }}
                >
                  <span>{s.brand.trim() || s.business}</span>
                  <strong>{s.name}</strong>
                </div>
                <dl>
                  {[
                    ["Business", s.business + " · " + q?.[1]],
                    [
                      "Region",
                      [countryName(s.country), s.currency, s.timezone].join(
                        " · ",
                      ),
                    ],
                    ["Objective", objectives.find((x) => x[0] === s.goal)?.[1]],
                    [q?.[2], s.answer],
                    ["Inquiries", s.channel + " " + s.phone],
                    ["Template", t.title],
                    [
                      "Rates",
                      s.template === 6
                        ? s.rate + " per kW, " + s.fee + " for backup"
                        : s.rate +
                          (money ? " per unit + " + s.fee + " fixed" : ""),
                    ],
                    ...(s.source
                      ? [["Rate card", s.source + " · " + s.rows[s.row]?.[0]]]
                      : []),
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <Test draft={draft(s)} />
              </>
            )}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className="ob-nav">
            {n > 0 && (
              <Button
                variant="outline"
                disabled={busy || reading}
                onClick={() => go(n - 1)}
              >
                <ArrowLeft />
                Back
              </Button>
            )}
            <Button type="submit" disabled={busy || reading}>
              {busy
                ? "Saving…"
                : reading
                  ? "Reading…"
                  : n === 0
                    ? "Get started"
                    : n === 6
                      ? "Save draft"
                      : "Continue"}
              <ArrowRight />
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
