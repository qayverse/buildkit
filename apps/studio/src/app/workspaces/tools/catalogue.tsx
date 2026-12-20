"use client";
import { QuoteOptions } from "../quote-options";
import { optionPrice } from "../../public-runtime/option-price";
import { ManualStart } from "../builder/manual";
import { UnitStarter } from "./unit-starter";
import { ConnectedAssistant } from "../resources/assistant";
import Link from "next/link";
import { useWorkspaceRefresh } from "../refresh";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, reason, Failure } from "../../onboarding/store";
import {
  Star,
  Search,
  Eye,
  ArrowRight,
  Plus,
  Package,
  Printer,
  Sun,
  CalendarDays,
  Truck,
  Compass,
  BadgeCheck,
  Layers,
  type LucideIcon,
} from "lucide-react";
import { Button, Overlay, Loader } from "../../controls";
import { Dropdown } from "../../dropdown";
import "./catalogue.css";

const icons: Record<string, LucideIcon> = {
  "product-pricing": Package,
  "printing-quote": Printer,
  "solar-package-demo": Sun,
  "solar-estimator": Sun,
  "event-budget": CalendarDays,
  "shipping-estimate": Truck,
  "product-finder": Compass,
  "eligibility-check": BadgeCheck,
};
function TemplateIcon({ item }: { item: Template }) {
  const Icon = icons[item.id] ?? Layers;
  return (
    <span className="template-icon" data-kind={item.id}>
      <Icon size={23} strokeWidth={1.8} aria-hidden />
    </span>
  );
}
const titleCase = (s: string) =>
  s === "ecommerce" ? "E-commerce" : s.charAt(0).toUpperCase() + s.slice(1);
const examples: Record<string, [string, string]> = {
  "solar-package-demo": [
    "Bill band and optional battery",
    "Rs. 25,000 bill → 5 kW example · Rs. 500,000",
  ],
  "wedding-marquee": [
    "Lahore · 150–800 guests · WhatsApp enquiry",
    "300 Gold guests + hall and three extras = Rs. 1,065,000",
  ],
  "vinyl-banner": [
    "Area rate, minimum area and finishing",
    "2 × 1.5 m at $18/m² = $54",
  ],
  "buffet-trays": [
    "Servings per tray and delivery fee",
    "25 guests need 3 trays at $48 = $144",
  ],
  "gift-pack": [
    "Box prices and wrapping per box",
    "12 standard boxes at $18 = $216",
  ],
  "paint-labour": [
    "Labour per square metre, per coat",
    "5 × 4 m room, 3 m high, two coats = $324",
  ],
  "printing-quote": [
    "Your price per copy and setup fee",
    "100 copies × $0.20 + $10 = $30",
  ],
  "event-budget": [
    "Your meal price and venue hire",
    "200 guests × PKR 2,500 + 150,000 = 650,000",
  ],
  "shipping-estimate": [
    "Your price per kilogram and handling fee",
    "5 kg × $5 + $3 = $28",
  ],
  "product-pricing": [
    "Your unit price and order fee",
    "100 items × $20 = $2,000",
  ],
  "product-finder": ["Your budget threshold", "Match a customer to an option"],
  "eligibility-check": ["Your minimum order", "Check if an order qualifies"],
  "solar-estimator": ["A sample monthly bill", "Private example only"],
};
type Template = {
  version: string;
  id: string;
  title: string;
  description: string;
  goal: string;
  industryIds: string[];
  defaultConfig?: {
    currency?: string;
    wedding?: boolean;
    fields?: {
      id: string;
      label: string;
      type: string;
      chargeBy?: string;
      required?: boolean;
      options?: {
        value: string;
        label: string;
        description?: string;
        priceDelta?: number;
      }[];
      defaultValue?: unknown;
      min?: number;
      max?: number;
      step?: number;
    }[];
  };
};
export function Catalogue({
  workspace,
  onCreated,
  editable,
}: {
  workspace: string;
  editable: boolean;
  onCreated: (id: string) => void;
}) {
  const params = useSearchParams();
  const creating = useRef(false);
  const requestSlug = useRef("");
  const [manualError, manualWarn] = useState("");
  const preview = useRef<HTMLDialogElement>(null);
  const [start, setStart] = useState<"manual" | "unit" | "assist" | "">(
    params.get("start") === "manual" ? "manual" : "",
  );
  const [items, set] = useState<Template[]>([]),
    [loading, setLoading] = useState(true),
    [attempt, retry] = useState(0),
    [industry, setIndustry] = useState("All"),
    [opening, setOpening] = useState(""),
    [favorites, favorite] = useState<string[]>([]),
    [query, search] = useState(params.get("q")?.slice(0, 120) ?? ""),
    [goal, filter] = useState("All"),
    [saved, onlySaved] = useState(false),
    [selected, select] = useState<Template>(),
    [values, input] = useState<Record<string, string>>({}),
    [result, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (!selected || preview.current?.open) return;
    preview.current?.showModal();
    preview.current?.querySelector("form")?.requestSubmit();
  }, [selected]);
  const manualOpen = start === "manual";
  useEffect(() => {
    if (manualOpen) return;
    let active = true;
    Promise.all([
      fetch("/api/templates", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw Error("Template service is unavailable.");
        return response.json();
      }),
      api<{ items: Template[] }>(
        "/" + workspace + "/templates/favorites",
      ).catch(() => null),
    ])
      .then(([catalogue, saved]) => {
        if (active) {
          warn("");
          set(catalogue.items);
          if (saved) favorite(saved.items.map((item) => item.id));
          else
            warn(
              "Saved favourites are unavailable. You can still try examples.",
            );
        }
      })
      .catch((e) => {
        if (active) warn(reason(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspace, attempt, manualOpen]);
  useWorkspaceRefresh(() => {
    if (!busy) retry((n) => n + 1);
  });
  async function create(
    template?: Template,
    name?: string,
    config?: Record<string, unknown>,
  ) {
    if (busy || !editable || creating.current) return;
    creating.current = true;
    manualWarn("");
    if (config?.manual && !requestSlug.current)
      requestSlug.current = "tool-" + crypto.randomUUID();
    wait(true);
    warn("");
    try {
      const created = await api<{ id: string }>(
        "/" + workspace + "/widgets",
        "POST",
        {
          source: template ? "template" : "blank",
          templateId: template?.id,
          templateVersion: template?.version,
          name: name ?? template?.title ?? "Untitled tool",
          config,
          slug: config?.manual
            ? requestSlug.current
            : "tool-" + crypto.randomUUID(),
        },
      );
      onCreated(created.id);
    } catch (e) {
      if (config?.manual) {
        // A slow response can arrive after the draft has already been committed.
        if (!(e instanceof Failure) || e.status >= 500 || e.status === 409) {
          const recent = await api<{ items: { id: string; slug: string }[] }>(
            "/" + workspace + "/widgets?limit=50&sort=updated_desc",
          ).catch(() => null);
          const found = recent?.items.find(
            (item) => item.slug === requestSlug.current,
          );
          if (found) {
            onCreated(found.id);
            return;
          }
          manualWarn(
            "We couldn't confirm the save. Your questions are still here. Check My tools or retry with the same draft.",
          );
        } else manualWarn(reason(e));
      } else warn(reason(e));
      creating.current = false;
    } finally {
      wait(false);
    }
  }
  const industries = Array.from(
    new Set(items.flatMap((t) => t.industryIds)),
  ).sort();
  const searchAliases: Record<string, string> = {
    "printing-quote": "flyers leaflets cards copies printing",
    "event-budget": "catering dinner wedding venue marquee party guests",
    "shipping-estimate": "delivery courier parcel freight kg",
    "product-pricing": "bulk wholesale price per unit supplier",
    "product-finder": "recommendation shop budget",
    "eligibility-check": "minimum order qualify",
  };
  const filtered = items.filter(
    (t) =>
      (goal === "All" || t.goal === goal) &&
      (industry === "All" || t.industryIds.includes(industry)) &&
      (!saved || favorites.includes(t.id)) &&
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [
            t.title,
            t.id,
            t.description,
            t.goal,
            ...t.industryIds,
            searchAliases[t.id],
          ]
            .join(" ")
            .toLowerCase()
            .includes(word),
        ),
  );
  const activeFilters =
    !!query || goal !== "All" || industry !== "All" || saved;
  function clear() {
    search("");
    filter("All");
    setIndustry("All");
    onlySaved(false);
  }
  if (start === "manual" && editable)
    return (
      <ManualStart
        busy={busy}
        save={(name, c) => create(undefined, name, c)}
        error={manualError}
        cancel={() => {
          requestSlug.current = "";
          manualWarn("");
          warn("");
          setStart("");
        }}
      />
    );
  return (
    <section className="template-browser">
      <div className="lib-head">
        <div>
          <small>New tool</small>
          <h1>Template library</h1>
          <p>
            Try a sample with your own numbers. Nothing is saved until you
            create a private draft.
          </p>
        </div>
        <div className="start-choices">
          {editable && (
            <Link href={"/onboarding?workspace=" + workspace}>
              Guide me through setup →
            </Link>
          )}
          <Button
            disabled={busy || !editable}
            onClick={() => {
              warn("");
              setStart("manual");
            }}
          >
            <Plus size={17} aria-hidden /> Start from scratch
          </Button>
          <Button
            variant="outline"
            disabled={busy || !editable}
            aria-expanded={start === "unit"}
            onClick={() => setStart(start === "unit" ? "" : "unit")}
          >
            <Plus size={17} aria-hidden /> Quick unit price
          </Button>
        </div>
      </div>
      {editable && (
        <div className="lib-actions">
          <Button
            variant="quiet"
            aria-expanded={start === "assist"}
            onClick={() => setStart(start === "assist" ? "" : "assist")}
          >
            Describe your tool with AI
          </Button>
          <Button variant="quiet" disabled={busy} onClick={() => create()}>
            Advanced blank tool
          </Button>
        </div>
      )}
      {editable && start === "unit" && (
        <UnitStarter
          save={(name, config) => create(undefined, name, config)}
          busy={busy}
        />
      )}
      {editable && start === "assist" && (
        <ConnectedAssistant workspace={workspace} />
      )}
      <div className="template-filters">
        <label className="template-search">
          <Search size={17} aria-hidden />
          <input
            aria-label="Search templates"
            placeholder="Search by name, industry or objective"
            type="search"
            maxLength={120}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Dropdown
          compact
          label="Template objective"
          value={goal}
          options={[
            { value: "All", label: "All objectives" },
            ...Array.from(new Set(items.map((t) => t.goal))).map((value) => ({
              value,
              label: titleCase(value),
            })),
          ]}
          onChange={filter}
        />
        <Dropdown
          compact
          label="Industry"
          value={industry}
          options={[
            { value: "All", label: "All industries" },
            ...industries.map((value) => ({ value, label: titleCase(value) })),
          ]}
          onChange={setIndustry}
        />
        <Button
          variant="outline"
          aria-pressed={saved}
          onClick={() => onlySaved(!saved)}
        >
          <Star size={16} fill={saved ? "currentColor" : "none"} aria-hidden />{" "}
          Favorites ({favorites.length})
        </Button>
      </div>
      {error && !selected && (
        <div role="alert">
          {error}{" "}
          <Button
            variant="outline"
            onClick={() => {
              setLoading(true);
              retry((n) => n + 1);
            }}
          >
            Reload library
          </Button>
        </div>
      )}
      {loading ? (
        <Loader label="Loading templates" />
      ) : !error || items.length ? (
        <>
          <div className="template-count">
            <strong role="status">
              {filtered.length}{" "}
              {filtered.length === 1 ? "template" : "templates"}
              {saved ? " in favorites" : ""}
            </strong>
            {activeFilters && (
              <Button variant="quiet" onClick={clear}>
                Clear filters
              </Button>
            )}
          </div>
          {!filtered.length && (
            <div className="panel template-empty">
              {saved && !favorites.length ? (
                <>
                  <Star size={26} />
                  <h2>No favorites yet</h2>
                  <p>Select the star on a template to save it here.</p>
                </>
              ) : (
                <>
                  <Search size={26} />
                  <h2>No matching templates</h2>
                  <p>Try another keyword or broaden your filters.</p>
                </>
              )}
              <Button variant="outline" onClick={clear}>
                Show all templates
              </Button>
            </div>
          )}
          <div className="template-grid">
            {filtered.map((t) => (
              <article key={t.id} className="template-card">
                <div className="template-card-top">
                  <TemplateIcon item={t} />
                  <span className="template-goal">{titleCase(t.goal)}</span>
                  <Button
                    variant="quiet"
                    className="template-star"
                    aria-label={"Favorite " + t.title}
                    title={
                      favorites.includes(t.id)
                        ? "Remove from favorites"
                        : "Add to favorites"
                    }
                    disabled={busy}
                    aria-pressed={favorites.includes(t.id)}
                    onClick={async () => {
                      wait(true);
                      warn("");
                      try {
                        const selected = favorites.includes(t.id);
                        await api(
                          "/" + workspace + "/templates/" + t.id + "/favorite",
                          selected ? "DELETE" : "POST",
                          {},
                        );
                        favorite(
                          selected
                            ? favorites.filter((id) => id !== t.id)
                            : [...favorites, t.id],
                        );
                      } catch (e) {
                        warn(reason(e));
                      } finally {
                        wait(false);
                      }
                    }}
                  >
                    <Star
                      size={18}
                      fill={favorites.includes(t.id) ? "currentColor" : "none"}
                      aria-hidden
                    />
                  </Button>
                </div>
                <h2>{t.title}</h2>
                <p>{t.description}</p>
                {examples[t.id] && (
                  <div className="starter-proof">
                    <span>
                      You&apos;ll need {examples[t.id][0].toLowerCase()}
                    </span>
                    <strong>{examples[t.id][1]}</strong>
                  </div>
                )}
                <div className="template-tags">
                  {t.industryIds.map((id) => (
                    <span key={id}>{titleCase(id)}</span>
                  ))}
                </div>
                <div className="template-actions">
                  <Button
                    disabled={busy}
                    onClick={async () => {
                      try {
                        wait(true);
                        warn("");
                        setOpening(t.id);
                        const response = await fetch(
                          "/api/templates?id=" + t.id,
                          {
                            cache: "no-store",
                          },
                        );
                        if (!response.ok) throw Error();
                        const detail: Template = await response.json();
                        select(detail);
                        input(
                          Object.fromEntries(
                            (detail.defaultConfig?.fields ?? []).map((f) => [
                              f.id,
                              detail.id === "wedding-marquee" && f.id === "date"
                                ? new Date(Date.now() + 86400000 * 30)
                                    .toISOString()
                                    .slice(0, 10)
                                : detail.id === "wedding-marquee" &&
                                    f.id === "extras"
                                  ? "Premium decor,Sound system,Valet parking"
                                  : String(f.defaultValue ?? ""),
                            ]),
                          ),
                        );
                        show("");
                      } catch {
                        warn("Couldn’t load template details.");
                      } finally {
                        wait(false);
                        setOpening("");
                      }
                    }}
                    aria-label={"Preview " + t.title}
                  >
                    <Eye size={15} aria-hidden />
                    {opening === t.id ? "Loading…" : "Try sample"}
                  </Button>
                  <Button
                    variant="outline"
                    aria-label={"Create private draft from " + t.title}
                    disabled={busy || !editable}
                    onClick={() => create(t)}
                  >
                    Create draft <ArrowRight size={15} aria-hidden />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : null}
      <Overlay
        className="template-dialog"
        panel={preview}
        title="Template preview"
        onClose={() => {
          select(undefined);
          warn("");
        }}
      >
        {selected && (
          <section className="template-preview">
            <div className="template-card-top">
              <TemplateIcon item={selected} />
              <span className="template-goal">
                {titleCase(selected.goal)} · Preview
              </span>
            </div>
            <h2>{selected.title}</h2>
            <p>
              {selected.description} Try sample inputs without saving a draft.{" "}
              {selected.id === "wedding-marquee" &&
                "This is an estimate. The venue confirms taxes, final charges and availability."}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                warn("");
                show("");
                wait(true);
                try {
                  const response = await fetch("/api/templates", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      templateId: selected.id,
                      inputs: Object.fromEntries(
                        (selected.defaultConfig?.fields ?? []).map((f) => [
                          f.id,
                          f.type === "number"
                            ? Number(values[f.id])
                            : f.type === "boolean"
                              ? values[f.id] === "true"
                              : f.type === "multi_select"
                                ? values[f.id].split(",").filter(Boolean)
                                : values[f.id],
                        ]),
                      ),
                    }),
                  });
                  if (!response.ok) throw Error();
                  const value = await response.json();
                  show(
                    value.validationErrors?.length
                      ? value.validationErrors
                          .map((e: { message: string }) => e.message)
                          .join(" · ")
                      : value.decisions?.length
                        ? value.decisions
                            .map(
                              (d: { label: string; explanation: string }) =>
                                d.label + " — " + d.explanation,
                            )
                            .join(" · ")
                        : (value.derivedValues?.sampleKW
                            ? value.derivedValues.sampleKW +
                              " kW sample package · "
                            : "") +
                          new Intl.NumberFormat("en-US", {
                            style: "currency",
                            currency: value.currency,
                          }).format(value.total),
                  );
                } catch {
                  warn(
                    "Template simulation failed. Review the inputs and retry.",
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              {selected.defaultConfig?.fields?.map((f) =>
                f.options?.length ? (
                  <QuoteOptions
                    key={f.id}
                    f={f}
                    disabled={busy}
                    value={values[f.id] ?? ""}
                    wedding={selected.id === "wedding-marquee"}
                    price={(amount) =>
                      optionPrice(
                        amount,
                        selected.defaultConfig?.currency,
                        f.chargeBy,
                        selected.defaultConfig?.fields ?? [],
                        selected.id === "wedding-marquee" && f.id === "menu",
                      )
                    }
                    update={(v) => {
                      show("");
                      input({ ...values, [f.id]: v });
                    }}
                  />
                ) : f.type === "boolean" ? (
                  <Dropdown
                    key={f.id}
                    label={f.label}
                    disabled={busy}
                    value={values[f.id] || "false"}
                    options={[
                      { value: "true", label: "Yes" },
                      { value: "false", label: "No" },
                    ]}
                    onChange={(v) => {
                      show("");
                      input({ ...values, [f.id]: v });
                    }}
                  />
                ) : (
                  <label key={f.id}>
                    {f.label}
                    <input
                      type={
                        f.id === "date"
                          ? "date"
                          : f.type === "number"
                            ? "number"
                            : "text"
                      }
                      disabled={busy}
                      min={f.min}
                      max={f.max}
                      step={f.step ?? "any"}
                      required
                      value={values[f.id] ?? ""}
                      onChange={(e) => {
                        show("");
                        input({ ...values, [f.id]: e.target.value });
                      }}
                    />
                  </label>
                ),
              )}
              <Button variant="outline" type="submit" disabled={busy}>
                Update example
              </Button>
            </form>
            <output aria-live="polite">
              {busy && !result && "Calculating…"}
              {result && (
                <>
                  <small>Sample result</small>
                  {result}
                </>
              )}
            </output>
            {error && <p role="alert">{error}</p>}
            <Button
              disabled={busy || !editable}
              onClick={() => create(selected)}
            >
              Create private draft
            </Button>
          </section>
        )}
      </Overlay>
    </section>
  );
}
