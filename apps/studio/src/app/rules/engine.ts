import type { Document } from "../builder/document";
export type Condition = { field: string; equals: string };
export type Visibility = { target: string; when: Condition };
export type PriceRule = {
  when: Condition;
  and?: Condition;
  rate: string;
  fee: string;
};
export type Rules = {
  version: 1;
  quantity: string;
  rate: string;
  fee: string;
  minimum: string;
  maximum: string;
  visibility: Visibility[];
  prices: PriceRule[];
  decision?: { when: Condition; yes: string; no: string };
};
export const decimal = /^\d{1,6}(\.\d{1,2})?$/;
export function cents(value: string): bigint {
  if (!decimal.test(value))
    throw Error(
      "Use a non-negative number with up to six digits and two decimal places.",
    );
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}
export function validate(r: Rules, d: Document): string {
  if (
    !r ||
    r.version !== 1 ||
    !Array.isArray(r.prices) ||
    !Array.isArray(r.visibility) ||
    r.prices.length > 100 ||
    r.visibility.length > 40 ||
    r.visibility.some((v) => !v || !v.when) ||
    r.prices.some((p) => !p || !p.when)
  )
    return "Invalid rule document.";
  const field = (id: string) => d.fields.find((f) => f.id === id);
  if (
    !field(r.quantity) ||
    !["Quantity", "Number"].includes(field(r.quantity)!.kind)
  )
    return "Choose a numeric quantity field.";
  try {
    cents(r.rate);
    cents(r.fee);
    if (cents(r.minimum) > cents(r.maximum))
      return "Minimum must be at most maximum.";
    for (const p of r.prices) {
      cents(p.rate);
      cents(p.fee);
    }
  } catch (e) {
    return e instanceof Error ? e.message : "Invalid number.";
  }
  const conditions = [
    ...r.prices.flatMap((p) => (p.and ? [p.when, p.and] : [p.when])),
    ...r.visibility.map((v) => v.when),
    ...(r.decision ? [r.decision.when] : []),
  ];
  if (
    conditions.some(
      (c) =>
        !c ||
        !field(c.field) ||
        typeof c.equals !== "string" ||
        !c.equals.trim() ||
        c.equals.length > 200,
    )
  )
    return "Every condition needs a field and a comparison value.";
  if (
    new Set(r.prices.map((p) => JSON.stringify([p.when, p.and]))).size !==
    r.prices.length
  )
    return "Remove duplicate pricing conditions.";
  const targets = new Set<string>();
  for (const v of r.visibility) {
    const target = field(v.target),
      source = field(v.when.field);
    if (
      !target ||
      !source ||
      target.id === r.quantity ||
      target.id === source.id ||
      source.step > target.step ||
      targets.has(target.id)
    )
      return "Visibility requires a unique target and a different field from the same or an earlier step.";
    targets.add(target.id);
  }
  function cycle(id: string, chain: Set<string>): boolean {
    if (chain.has(id)) return true;
    const rule = r.visibility.find((v) => v.target === id);
    return !!rule && cycle(rule.when.field, new Set([...chain, id]));
  }
  if (r.visibility.some((v) => cycle(v.target, new Set())))
    return "Visibility rules contain a cycle.";
  if (
    r.decision &&
    [r.decision.yes, r.decision.no].some(
      (v) => typeof v !== "string" || !v.trim() || v.length > 160,
    )
  )
    return "Enter both decision results.";
  return "";
}
export function visible(
  id: string,
  r: Rules,
  values: Record<string, string>,
  seen = new Set<string>(),
): boolean {
  if (seen.has(id)) return false;
  const rule = r.visibility.find((v) => v.target === id);
  return (
    !rule ||
    (visible(rule.when.field, r, values, new Set([...seen, id])) &&
      values[rule.when.field] === rule.when.equals)
  );
}
export function evaluate(
  r: Rules,
  d: Document,
  values: Record<string, string>,
  currency = "USD",
): string {
  const error = validate(r, d);
  if (error) return error;
  try {
    const quantity = cents(values[r.quantity] ?? "");
    if (quantity < cents(r.minimum) || quantity > cents(r.maximum))
      return (
        "Quantity must be between " + r.minimum + " and " + r.maximum + "."
      );
    const match = (c: Condition) =>
      visible(c.field, r, values) && values[c.field] === c.equals;
    if (r.decision)
      return match(r.decision.when) ? r.decision.yes : r.decision.no;
    const selected = r.prices.find(
      (p) => match(p.when) && (!p.and || match(p.and)),
    );
    const total =
      (quantity * cents(selected?.rate ?? r.rate) + BigInt(50)) / BigInt(100) +
      cents(selected?.fee ?? r.fee);
    return (
      currency +
      " " +
      (total / BigInt(100)).toLocaleString("en-US") +
      "." +
      String(total % BigInt(100)).padStart(2, "0")
    );
  } catch {
    return "Enter a valid quantity.";
  }
}
