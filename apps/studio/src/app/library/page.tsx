"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, ArrowRight, Layers } from "lucide-react";
import { Brand, Test, useWorkspace } from "../shared";
import { Dropdown } from "../dropdown";
import { templates, initial } from "../model";
import { rank } from "../onboarding/discovery";
import "./library.css";
export default function Library() {
  const { data, save, fallback, error } = useWorkspace(),
    router = useRouter();
  const [query, search] = useState(""),
    [category, choose] = useState("All industries"),
    [goal, filter] = useState("All objectives"),
    [saved, onlySaved] = useState(false),
    [selected, select] = useState<number>(),
    [message, notify] = useState("");
  if (!data || error) return fallback;
  const categories = [
    "Printing",
    "Events",
    "Logistics",
    "Retail",
    "General",
    "Retail",
    "Solar",
  ];
  const favorites = data.favorites ?? [];
  const setup = data.tools.find((t) => t.setup)?.setup;
  const best = setup ? rank(setup)[0]?.index : undefined;
  const matches = templates
    .map((template, index) => ({ template, index }))
    .filter(
      ({ template, index }) =>
        (category === "All industries" || categories[index] === category) &&
        (goal === "All objectives" || template.goal === goal) &&
        (!saved || favorites.includes(index)) &&
        (template.title + " " + template.why)
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => Number(b.index === best) - Number(a.index === best));
  function start(index: number) {
    if (!data) return;
    if (data.started) {
      notify("Resume your existing draft before starting another.");
      return;
    }
    if (
      save({
        ...data,
        started: true,
        draft: {
          ...initial,
          business: data.business,
          industry: data.industry,
          name: index < 0 ? "" : templates[index].title,
          template: Math.max(0, index),
          step: 2,
          rate: index < 0 ? "" : "10",
          fee: "0",
        },
      })
    )
      router.push("/create");
  }
  return (
    <main className="lib">
      <Brand />
      <nav>
        <Link href="/">Dashboard</Link>
        <Link href="/tools">My tools</Link>
      </nav>
      <div className="lib-head">
        <div>
          <h1>Template library</h1>
          <p>Choose a starting point for your next customer tool.</p>
        </div>
        <button className="secondary" onClick={() => start(-1)}>
          Start from scratch
        </button>
      </div>
      <div className="lib-filters">
        <label>
          Search templates
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <Dropdown
          label="Industry"
          value={category}
          options={["All industries", ...new Set(categories)]}
          onChange={choose}
        />
        <Dropdown
          label="Objective"
          value={goal}
          options={["All objectives", ...new Set(templates.map((t) => t.goal))]}
          onChange={filter}
        />
        <button
          className="secondary"
          aria-pressed={saved}
          onClick={() => onlySaved(!saved)}
        >
          Favorites
        </button>
      </div>
      {message && (
        <p role="status">
          {message} <Link href="/create">Resume draft</Link>
        </p>
      )}
      <div className="lib-grid">
        {matches.map(({ template: t, index: i }) => (
          <article className="panel lib-card" key={t.title}>
            <div className="heading">
              <i>
                <t.icon />
              </i>
              <button
                aria-label={"Favorite " + t.title}
                aria-pressed={favorites.includes(i)}
                onClick={() =>
                  save({
                    ...data,
                    favorites: favorites.includes(i)
                      ? favorites.filter((n) => n !== i)
                      : [...favorites, i],
                  })
                }
              >
                <Star fill={favorites.includes(i) ? "currentColor" : "none"} />
              </button>
            </div>
            <small>
              {categories[i]} · {best === i ? "Recommended" : t.goal}
            </small>
            <h2>{t.title}</h2>
            <p>{t.why}</p>
            <button
              onClick={() => {
                select(i);
                requestAnimationFrame(() =>
                  document.getElementById("template-details")?.focus(),
                );
              }}
            >
              View template <ArrowRight />
            </button>
          </article>
        ))}
      </div>
      {!matches.length && (
        <p role="status">No templates match these filters.</p>
      )}
      {selected !== undefined && (
        <section id="template-details" tabIndex={-1} className="panel lib-card">
          <h2>Template details</h2>
          <p>{templates[selected].why}</p>
          <Test
            key={selected}
            draft={{
              ...initial,
              template: selected,
              name: templates[selected].title,
              rate: "10",
              fee: "0",
            }}
          />
          <button className="primary" onClick={() => start(selected)}>
            <Layers />
            Customize template
          </button>
          <button onClick={() => select(undefined)}>Close details</button>
        </section>
      )}
    </main>
  );
}
