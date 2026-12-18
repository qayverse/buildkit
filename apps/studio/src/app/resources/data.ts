import { rates } from "../onboarding/discovery";
import type { Tool, Workspace } from "../model";
export type RateRow = { name: string; rate: string; fee: string };
export type RateVersion = {
  id: string;
  at: string;
  source: string;
  currency: string;
  rows: RateRow[];
};
export type RateCard = { id: string; name: string; versions: RateVersion[] };
export function parseRates(text: string): RateRow[] {
  return rates(text).map(([name, rate, fee]) => ({ name, rate, fee }));
}
export function checkRows(rows: RateRow[]): string {
  try {
    parseRates(
      "name,rate,fee\n" +
        rows.map((r) => [r.name, r.rate, r.fee].join(",")).join("\n"),
    );
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : "Check the rows.";
  }
}
export function changes(before: RateRow[], after: RateRow[]) {
  return [...new Set([...before, ...after].map((r) => r.name))].map((name) => {
    const old = before.find((r) => r.name === name),
      next = after.find((r) => r.name === name);
    return {
      name,
      old,
      next,
      status: !old
        ? "Added"
        : !next
          ? "Removed"
          : Number(old.rate) !== Number(next.rate) ||
              Number(old.fee) !== Number(next.fee)
            ? "Changed"
            : "Unchanged",
    };
  });
}
export function affected(card: RateCard, tools: Tool[]) {
  return tools.filter((t) => t.rateSource?.card === card.id);
}
export function applyVersion(
  data: Workspace,
  card: RateCard,
  version: RateVersion,
  selected: string[],
): Workspace {
  const tools = data.tools.map((t) => {
    if (!selected.includes(t.id)) return t;
    const row = version.rows.find((r) => r.name === t.rateSource?.row);
    if (
      !row ||
      t.archived ||
      t.live ||
      t.rules ||
      t.template === 3 ||
      t.template === 4 ||
      t.rateSource?.card !== card.id ||
      (t.currency ?? "USD") !== version.currency
    )
      throw Error(
        "A selected tool cannot receive this update. Review the affected tools.",
      );
    return {
      ...t,
      rate: row.rate,
      fee: row.fee,
      savedAt: version.at,
      history: [
        { name: t.name, rate: t.rate, fee: t.fee, at: t.savedAt ?? "" },
        ...(t.history ?? []),
      ],
      rateSource: { card: card.id, version: version.id, row: row.name },
    };
  });
  if (
    new Set(selected).size !== selected.length ||
    selected.some((id) => !data.tools.some((t) => t.id === id))
  )
    throw Error("Selection changed. Review the tools again.");
  return {
    ...data,
    tools,
    rateCards: (data.rateCards ?? []).some((c) => c.id === card.id)
      ? data.rateCards!.map((c) =>
          c.id === card.id
            ? { ...card, versions: [version, ...card.versions] }
            : c,
        )
      : [{ ...card, versions: [version] }, ...(data.rateCards ?? [])],
  };
}

export function validCards(cards: unknown): boolean {
  if (!Array.isArray(cards) || cards.length > 30) return false;
  try {
    return cards.every(
      (c: RateCard) =>
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        c.name.trim().length > 0 &&
        c.name.length <= 80 &&
        Array.isArray(c.versions) &&
        c.versions.length > 0 &&
        c.versions.length <= 20 &&
        c.versions.every(
          (v) =>
            typeof v.id === "string" &&
            typeof v.source === "string" &&
            v.source.length <= 200 &&
            /^[A-Z]{3}$/.test(v.currency) &&
            Number.isFinite(Date.parse(v.at)) &&
            Array.isArray(v.rows) &&
            !checkRows(v.rows),
        ),
    );
  } catch {
    return false;
  }
}
