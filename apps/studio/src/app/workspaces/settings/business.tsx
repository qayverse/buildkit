"use client";
import { useState } from "react";
import {
  countries,
  countryName,
  currencies,
  zones,
} from "../../onboarding/discovery";
import { Building2, Globe2, Clock3, Coins, Layers3 } from "lucide-react";
import { Button } from "../../controls";
import { Dropdown } from "../../dropdown";
import { settingsApi as call } from "./client";
import { type Context, type Fact, type Profile, stamp } from "./types";
const countryOptions = countries
  .map((value) => ({ value, label: countryName(value) + " (" + value + ")" }))
  .sort((a, b) => a.label.localeCompare(b.label, "en"));
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
const currencyOptions = currencies.map((value) => ({
  value,
  label: value + " · " + currencyNames.of(value),
}));
function withCurrent(
  options: { value: string; label: string }[],
  value: string,
) {
  return value && !options.some((option) => option.value === value)
    ? [{ value, label: value }, ...options]
    : options;
}
type Impact = {
  widgetId: string;
  name: string;
  revision: number;
  changes: {
    target: string;
    before: unknown;
    after: unknown;
    source: string;
  }[];
  error: string | null;
};
type Impacts = {
  profileRevision: number;
  items: Impact[];
  nextCursor: string | null;
};
type Binding = {
  widgetId: string;
  revision: number;
  metadata: {
    bindings: Record<string, string>;
    overrides: Record<string, string | number | boolean | null>;
  };
};
const targets = [
  "currency",
  "locale",
  "pricing.unitRate",
  "pricing.baseFee",
  "pricing.rangeSpreadPercent",
  "branding.primaryColor",
  "branding.accentColor",
  "branding.logoUrl",
  "leadCapture.whatsappNumber",
  "leadCapture.consentText",
  "results.headline",
];
export function Business({ base, data, busy, act }: Context) {
  const [profile, setProfile] = useState(data.profile),
    [impacts, setImpacts] = useState<Impacts>(),
    [history, setHistory] = useState<{ revision: number; createdAt: string }[]>(
      [],
    ),
    [historyCursor, setHistoryCursor] = useState<number | null>(null);
  const [tools, setTools] = useState<{ id: string; name: string }[]>([]),
    [toolCursor, setToolCursor] = useState<string | null>(null),
    [binding, setBinding] = useState<Binding>(),
    [target, setTarget] = useState("currency");
  const currency = String(profile.profile.currency ?? "");
  const facts = profile.profile.facts ?? [],
    canEdit = data.permissions.editBusiness;
  const field = (key: string, label: string, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        maxLength={500}
        value={String(profile.profile[key] ?? "")}
        onChange={(e) =>
          setProfile({
            ...profile,
            profile: { ...profile.profile, [key]: e.target.value },
          })
        }
      />
    </label>
  );
  async function save() {
    const clean = facts.map(({ key, value, confirmed }) => ({
      key,
      value,
      confirmed,
    }));
    setProfile(
      await call<Profile>(
        base + "/profile",
        "PATCH",
        {
          legalName: profile.legalName,
          industryId: profile.industryId,
          countryCode: profile.countryCode,
          timezone: profile.timezone,
          profile: { ...profile.profile, facts: clean },
        },
        profile.revision,
      ),
    );
  }
  function edit(index: number, change: Partial<Fact>) {
    setProfile({
      ...profile,
      profile: {
        ...profile.profile,
        facts: facts.map((fact, i) =>
          i === index ? { ...fact, ...change } : fact,
        ),
      },
    });
  }
  async function review(cursor = "") {
    setImpacts(
      await call<Impacts>(
        base + "/profile/impacts" + (cursor ? "?cursor=" + cursor : ""),
      ),
    );
  }
  async function versions(cursor?: number) {
    const value = await call<{
      items: { revision: number; createdAt: string }[];
      nextCursor: number | null;
    }>(base + "/profile/history" + (cursor ? "?cursor=" + cursor : ""));
    setHistory((old) => (cursor ? [...old, ...value.items] : value.items));
    setHistoryCursor(value.nextCursor);
  }
  async function loadTools(cursor = "") {
    const value = await call<{
      items: { id: string; name: string }[];
      nextCursor: string | null;
    }>(
      base +
        "/widgets?limit=20" +
        (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
    );
    setTools(value.items);
    setToolCursor(value.nextCursor);
  }
  return (
    <>
      <form
        className="panel lib-card"
        onSubmit={(e) => {
          e.preventDefault();
          void act(
            save,
            "Business profile saved. Published tools keep their approved prices.",
          );
        }}
      >
        <div className="settings-section-head">
          <div>
            <h2>Business profile</h2>
            <p>Keep the details your team and tools rely on in one place.</p>
          </div>
          <Building2 />
        </div>
        <fieldset disabled={!canEdit || busy}>
          <div className="settings-fields">
            <label>
              Business name
              <input
                required
                maxLength={160}
                value={profile.legalName}
                onChange={(e) =>
                  setProfile({ ...profile, legalName: e.target.value })
                }
              />
            </label>
            {field("email", "Business email", "email")}
            {field("phone", "Business phone", "tel")}
            {field("address", "Business address")}
          </div>
          <div className="region-fields">
            <h3>Regional settings</h3>
            <div className="settings-fields">
              <Dropdown
                label="Country code"
                icon={Globe2}
                disabled={!canEdit || busy}
                value={profile.countryCode ?? ""}
                options={[
                  { value: "", label: "Not set" },
                  ...withCurrent(countryOptions, profile.countryCode ?? ""),
                ]}
                onChange={(countryCode) =>
                  setProfile({ ...profile, countryCode: countryCode || null })
                }
              />
              <Dropdown
                label="Currency code"
                icon={Coins}
                disabled={!canEdit || busy}
                value={currency}
                options={[
                  { value: "", label: "Not set" },
                  ...withCurrent(currencyOptions, currency),
                ]}
                onChange={(value) =>
                  setProfile({
                    ...profile,
                    profile: { ...profile.profile, currency: value },
                  })
                }
              />
              <Dropdown
                label="Timezone"
                icon={Clock3}
                disabled={!canEdit || busy}
                required
                value={profile.timezone}
                options={Array.from(new Set([profile.timezone, ...zones]))
                  .filter(Boolean)
                  .map((value) => ({
                    value,
                    label: value.replaceAll("_", " "),
                  }))}
                onChange={(timezone) => setProfile({ ...profile, timezone })}
              />
            </div>
          </div>
          <div className="settings-footnote">
            <p>
              Profile updates never reprice published tools. Review and apply
              changes to drafts below.
            </p>
          </div>
          <Button type="submit">Save business profile</Button>
        </fieldset>
        {!canEdit && (
          <p>Ask an owner, admin or editor to update business details.</p>
        )}
      </form>
      <details className="panel business-advanced">
        <summary>
          <Layers3 size={19} />
          <span>
            Reusable business details
            <small>
              Optional · Share values across tools and review draft changes.
            </small>
          </span>
        </summary>
        <section className="lib-card">
          <h2>Shared values</h2>
          <p>
            Save a value once, such as your default currency. Confirm it, then
            link it to a field in each tool that should use it.
          </p>
          <fieldset disabled={!canEdit || busy}>
            {facts.map((fact, i) => (
              <div className="settings-fact" key={i}>
                <label>
                  Fact key
                  <input
                    aria-label={"Fact key " + (i + 1)}
                    value={fact.key}
                    maxLength={64}
                    onChange={(e) => edit(i, { key: e.target.value })}
                  />
                </label>
                <Dropdown
                  label={"Fact type " + (i + 1)}
                  value={typeof fact.value}
                  options={["string", "number", "boolean"]}
                  onChange={(type) =>
                    edit(i, {
                      value:
                        type === "number" ? 0 : type === "boolean" ? false : "",
                    })
                  }
                />
                {typeof fact.value === "boolean" ? (
                  <label className="settings-check">
                    <input
                      type="checkbox"
                      checked={fact.value}
                      onChange={(e) => edit(i, { value: e.target.checked })}
                    />
                    Fact value
                  </label>
                ) : (
                  <label>
                    Fact value
                    <input
                      aria-label={"Fact value " + (i + 1)}
                      type={typeof fact.value === "number" ? "number" : "text"}
                      step="any"
                      value={String(fact.value)}
                      maxLength={1000}
                      onChange={(e) =>
                        edit(i, {
                          value:
                            typeof fact.value === "number"
                              ? Number(e.target.value)
                              : e.target.value,
                        })
                      }
                    />
                  </label>
                )}
                <label className="settings-check">
                  <input
                    type="checkbox"
                    checked={fact.confirmed}
                    onChange={(e) => edit(i, { confirmed: e.target.checked })}
                  />
                  Confirmed
                </label>
                <small>
                  {fact.source ?? "manual"} · v{fact.version ?? "new"}
                </small>
                <Button
                  variant="quiet"
                  onClick={() =>
                    setProfile({
                      ...profile,
                      profile: {
                        ...profile.profile,
                        facts: facts.filter((_, index) => i !== index),
                      },
                    })
                  }
                >
                  Remove fact {i + 1}
                </Button>
              </div>
            ))}
            <div className="bk-line">
              <Button
                variant="outline"
                disabled={facts.length >= 100}
                onClick={() =>
                  setProfile({
                    ...profile,
                    profile: {
                      ...profile.profile,
                      facts: [
                        ...facts,
                        { key: "", value: "", confirmed: false },
                      ],
                    },
                  })
                }
              >
                Add business fact
              </Button>
              <Button onClick={() => void act(save, "Business facts saved.")}>
                Save facts
              </Button>
            </div>
          </fieldset>
        </section>
        {canEdit && (
          <section className="panel lib-card">
            <h2>Review before applying</h2>
            <p>
              A tool’s own value takes priority over a shared value. Review the
              affected drafts before applying changes. Live tools stay
              unchanged.
            </p>
            <div className="bk-line">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act(() => review(), "Impact review refreshed.")
                }
              >
                Review draft impacts
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void act(() => loadTools(), "")}
              >
                Link facts to a tool
              </Button>
              <Button
                variant="quiet"
                disabled={busy}
                onClick={() => void act(() => versions(), "")}
              >
                Profile history
              </Button>
            </div>
            {impacts && (
              <div className="settings-impact">
                {!impacts.items.length && (
                  <p>
                    No changes on this page. Your linked draft values are up to
                    date.
                  </p>
                )}
                {impacts.items.map((item) => (
                  <article className="settings-member" key={item.widgetId}>
                    <div>
                      <strong>{item.name}</strong>
                      {item.error ? (
                        <p role="alert">{item.error}</p>
                      ) : (
                        <ul>
                          {item.changes.map((change) => (
                            <li key={change.target}>
                              {change.target}: {String(change.before ?? "—")} →{" "}
                              {String(change.after ?? "—")}{" "}
                              <small>{change.source}</small>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <Button
                      disabled={busy || !!item.error}
                      onClick={() =>
                        void act(async () => {
                          await call(
                            base +
                              "/profile/impacts/" +
                              item.widgetId +
                              "/apply",
                            "POST",
                            { profileRevision: impacts.profileRevision },
                            item.revision,
                          );
                          await review();
                        }, "Reviewed facts applied to the private draft.")
                      }
                    >
                      Apply to draft
                    </Button>
                  </article>
                ))}
                {impacts.nextCursor && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      void act(() => review(impacts.nextCursor ?? ""), "")
                    }
                  >
                    Next impact page
                  </Button>
                )}
              </div>
            )}
            {!!tools.length && (
              <div className="settings-tool-list">
                <h3>Choose a saved tool</h3>
                {tools.map((tool) => (
                  <Button
                    key={tool.id}
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        async () =>
                          setBinding(
                            await call<Binding>(
                              base +
                                "/widgets/" +
                                tool.id +
                                "/profile-bindings",
                            ),
                          ),
                        "",
                      )
                    }
                  >
                    {tool.name}
                  </Button>
                ))}
                {toolCursor && (
                  <Button
                    variant="quiet"
                    onClick={() => void act(() => loadTools(toolCursor), "")}
                  >
                    Next tools
                  </Button>
                )}
              </div>
            )}
            {binding && (
              <div className="settings-binding">
                <h3>Link business details</h3>
                <p>
                  Link a value here to review future changes across tools. For a
                  one-time copy, enter the value in the tool editor instead.
                  Review each affected draft before applying changes.
                </p>
                <Dropdown
                  label="Tool field"
                  value={target}
                  options={targets}
                  onChange={setTarget}
                />
                <Dropdown
                  label="Business fact"
                  value={binding.metadata.bindings[target] ?? "Not linked"}
                  options={[
                    "Not linked",
                    ...facts.filter((f) => f.key).map((f) => f.key),
                  ]}
                  onChange={(key) => {
                    const bindings = { ...binding.metadata.bindings };
                    if (key === "Not linked") delete bindings[target];
                    else bindings[target] = key;
                    setBinding({
                      ...binding,
                      metadata: { ...binding.metadata, bindings },
                    });
                  }}
                />
                <label>
                  Tool override (leave blank to inherit)
                  <input
                    value={String(binding.metadata.overrides[target] ?? "")}
                    onChange={(e) => {
                      const overrides = { ...binding.metadata.overrides };
                      if (!e.target.value) delete overrides[target];
                      else
                        overrides[target] = target.startsWith("pricing.")
                          ? Number(e.target.value)
                          : e.target.value;
                      setBinding({
                        ...binding,
                        metadata: { ...binding.metadata, overrides },
                      });
                    }}
                  />
                </label>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      setBinding(
                        await call<Binding>(
                          base +
                            "/widgets/" +
                            binding.widgetId +
                            "/profile-bindings",
                          "PUT",
                          {
                            bindings: binding.metadata.bindings,
                            overrides: binding.metadata.overrides,
                          },
                          binding.revision,
                        ),
                      );
                    }, "Fact bindings saved to this draft.")
                  }
                >
                  Save tool bindings
                </Button>
              </div>
            )}
            {!!history.length && (
              <div>
                <h3>Saved profile versions</h3>
                {history.map((item) => (
                  <p key={item.revision}>
                    Version {item.revision} · {stamp(item.createdAt)}
                  </p>
                ))}
                {historyCursor && (
                  <Button
                    variant="outline"
                    onClick={() => void act(() => versions(historyCursor), "")}
                  >
                    Earlier versions
                  </Button>
                )}
              </div>
            )}
          </section>
        )}
      </details>
    </>
  );
}
