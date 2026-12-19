"use client";
import { useEffect, useState } from "react";
import { api, reason } from "../../onboarding/store";
import { Button } from "../../controls";
import { Dropdown } from "../../dropdown";
type Template = {
  id: string;
  title: string;
  description: string;
  goal: string;
  industryIds: string[];
  defaultConfig?: {
    fields?: {
      id: string;
      label: string;
      type: string;
      defaultValue?: unknown;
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
  onCreated: () => void;
}) {
  const [items, set] = useState<Template[]>([]),
    [favorites, favorite] = useState<string[]>([]),
    [query, search] = useState(""),
    [goal, filter] = useState("All"),
    [saved, onlySaved] = useState(false),
    [selected, select] = useState<Template>(),
    [values, input] = useState<Record<string, string>>({}),
    [result, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/templates", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw Error("Template service is unavailable.");
        return response.json();
      }),
      api<{ items: Template[] }>("/" + workspace + "/templates/favorites"),
    ])
      .then(([catalogue, saved]) => {
        if (active) {
          set(catalogue.items);
          favorite(saved.items.map((item) => item.id));
        }
      })
      .catch((e) => {
        if (active) warn(reason(e));
      });
    return () => {
      active = false;
    };
  }, [workspace]);
  async function create(template?: Template) {
    if (busy || !editable) return;
    wait(true);
    warn("");
    try {
      await api("/" + workspace + "/widgets", "POST", {
        source: template ? "template" : "blank",
        templateId: template?.id,
        name: template?.title ?? "Untitled tool",
        slug: "tool-" + crypto.randomUUID(),
      });
      onCreated();
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <div className="heading">
        <h2>Workspace template library</h2>
        <Button disabled={busy || !editable} onClick={() => create()}>
          Start from scratch
        </Button>
      </div>
      <div className="lib-filters">
        <label>
          Search templates
          <input
            type="search"
            maxLength={120}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Dropdown
          label="Template objective"
          value={goal}
          options={["All", "quote", "estimate", "recommend", "eligibility"]}
          onChange={filter}
        />
        <Button variant="outline" aria-pressed={saved} onClick={() => onlySaved(!saved)}>
          Favorites
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="lib-grid">
        {items
          .filter(
            (t) =>
              (goal === "All" || t.goal === goal) &&
              (!saved || favorites.includes(t.id)) &&
              (t.title + " " + t.description + " " + t.industryIds.join(" "))
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
          )
          .map((t) => (
            <article className="panel lib-card" key={t.id}>
              <span className="bk-chip">{t.goal}</span> <small>{t.industryIds.join(" · ")}</small>
              <h3>{t.title}</h3>
              <p>{t.description}</p>
              <Button
                variant="quiet"
                disabled={busy}
                aria-pressed={favorites.includes(t.id)}
                onClick={async () => {
                  wait(true);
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
                Favorite {t.title}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  try {
                    const response = await fetch("/api/templates?id=" + t.id, {
                      cache: "no-store",
                    });
                    if (!response.ok) throw Error();
                    const detail: Template = await response.json();
                    select(detail);
                    input(
                      Object.fromEntries(
                        (detail.defaultConfig?.fields ?? []).map((f) => [
                          f.id,
                          String(f.defaultValue ?? ""),
                        ]),
                      ),
                    );
                    show("");
                  } catch {
                    warn("Couldn’t load template details.");
                  }
                }}
              >
                View {t.title}
              </Button>
              <Button variant="outline" disabled={busy || !editable} onClick={() => create(t)}>
                Use {t.title}
              </Button>
            </article>
          ))}
      </div>
      {selected && (
        <section className="panel lib-card">
          <h2>{selected.title} details</h2>
          <p>{selected.description}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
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
                          .map((d: { label: string }) => d.label)
                          .join(" · ")
                      : new Intl.NumberFormat("en-US", {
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
            {selected.defaultConfig?.fields?.map((f) => (
              <label key={f.id}>
                {f.label}
                <input
                  type={f.type === "number" ? "number" : "text"}
                  step="any"
                  required
                  value={values[f.id] ?? ""}
                  onChange={(e) => input({ ...values, [f.id]: e.target.value })}
                />
              </label>
            ))}
            <Button type="submit" disabled={busy}>
              Test template
            </Button>
          </form>
          <output aria-live="polite">{result}</output>
        </section>
      )}
    </section>
  );
}
