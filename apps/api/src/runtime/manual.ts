import type { UniversalWidgetConfig } from "../widgets/universal-widget.schema";
import { multiplyMoney, addMoney } from "../rules/decimal";
import type { RulesEvaluationResult } from "../rules/rules-engine";

type ManualConfig = UniversalWidgetConfig & {
  manual: NonNullable<UniversalWidgetConfig["manual"]>;
};
export function validManual(c: UniversalWidgetConfig) {
  if (!c.manual)
    return !c.fields.some(
      (f) => f.rate !== undefined || f.chargeBy || f.calendar,
    );
  const { fields, manual, pricing } = c;
  if (
    c.wedding ||
    c.sections.length ||
    c.derivedVariables?.length ||
    c.lookupTables?.length ||
    c.decisionRules?.length ||
    c.validationRules?.length ||
    pricing.mode !== "per_unit" ||
    pricing.unitRate ||
    pricing.baseFee > 1e8 ||
    Math.abs(pricing.baseFee * 100 - Math.round(pricing.baseFee * 100)) >
      0.00001 ||
    pricing.decimals !== 2 ||
    !fields.length ||
    fields.length > 30
  )
    return false;
  const unique = (values: string[]) =>
    new Set(values.map((v) => v.toLowerCase())).size === values.length;
  if (!unique(fields.map((f) => f.id)) || !unique(fields.map((f) => f.label)))
    return false;
  const number = (id: string) =>
    fields.find((f) => f.id === id && f.type === "number" && f.required);
  const d = manual.decision;
  if (
    !!d !== !!c.results.kind ||
    (d &&
      (!number(d.field) ||
        pricing.baseFee ||
        d.tiers?.some(
          (tier, i, tiers) =>
            tier.minimum <= (tiers[i - 1]?.minimum ?? d.minimum) ||
            tier.minimum > (number(d.field)?.max ?? 1e6),
        ) ||
        d.minimum <= (number(d.field)?.min ?? 0) ||
        d.minimum > (number(d.field)?.max ?? 1e6)))
  )
    return false;
  let ceiling = pricing.baseFee;
  for (const f of fields) {
    if (
      !/^q[a-z0-9]+$/.test(f.id) ||
      f.defaultValue !== undefined ||
      f.visibleWhen ||
      (f.calendar && f.type !== "text")
    )
      return false;
    const multiplier = f.chargeBy ? number(f.chargeBy) : undefined;
    if (f.chargeBy && (!multiplier || multiplier.id === f.id || d))
      return false;
    if (multiplier?.chargeBy === f.id && f.rate && multiplier.rate)
      return false;
    const factor = multiplier?.max ?? 1;
    if (f.type === "number") {
      if (
        f.min === undefined ||
        f.max === undefined ||
        f.min < 0 ||
        f.max > 1e6 ||
        f.min >= f.max ||
        ![1, 0.01].includes(f.step ?? 0) ||
        (f.step === 1 &&
          (!Number.isInteger(f.min) || !Number.isInteger(f.max))) ||
        f.options ||
        (d && f.rate)
      )
        return false;
      ceiling += f.max * (f.rate ?? 0) * factor;
    } else if (
      f.type === "radio" ||
      f.type === "select" ||
      f.type === "multi_select"
    ) {
      const opts = f.options;
      if (
        !opts?.length ||
        opts.length > 20 ||
        f.rate ||
        !unique(opts.map((o) => o.value)) ||
        !unique(opts.map((o) => o.label))
      )
        return false;
      for (const o of opts) {
        const price = o.priceDelta ?? 0;
        if (
          !/^o[a-z0-9]+$/.test(o.value) ||
          price < 0 ||
          price > 1e8 ||
          (d && price) ||
          Math.abs(price * 100 - Math.round(price * 100)) > 0.00001
        )
          return false;
        ceiling += price * factor;
      }
    } else if (f.type !== "text" || f.options || f.rate || f.chargeBy)
      return false;
  }
  return ceiling <= 1e11 && (!!d || ceiling > 0);
}

// The same price lines and answer checks run for private previews, public quotes and submissions.
export function evaluateManual(
  c: ManualConfig,
  inputs: Record<string, unknown>,
): RulesEvaluationResult {
  const errors: RulesEvaluationResult["validationErrors"] = [];
  if (Object.keys(inputs).some((k) => !c.fields.some((f) => f.id === k)))
    errors.push({
      fieldId: "_form",
      message: "These questions changed. Reload the tool.",
    });
  const lines: RulesEvaluationResult["breakdown"] = [];
  const decisions: RulesEvaluationResult["decisions"] = [];
  let total = 0;
  function line(label: string, amount: number) {
    if (amount) {
      total = addMoney(total, amount);
      lines.push({ label, amount });
    }
  }
  const quantities = new Map<string, number>();
  for (const f of c.fields) {
    const v = inputs[f.id];
    const invalid = (message: string) =>
      errors.push({ fieldId: f.id, message: f.label + " — " + message });
    if (
      v === undefined ||
      v === "" ||
      (Array.isArray(v) && !v.length && f.type === "multi_select")
    ) {
      if (f.required) invalid("This answer is required.");
      continue;
    }
    if (f.type === "number") {
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < (f.min ?? 0) ||
        v > (f.max ?? 1e6) ||
        (f.step === 1
          ? !Number.isInteger(v)
          : Math.abs(v * 100 - Math.round(v * 100)) > 0.000001)
      )
        invalid(
          "Enter " +
            (f.step === 1
              ? "a whole number"
              : "a number with up to two decimals") +
            " between " +
            f.min +
            " and " +
            f.max +
            ".",
        );
      else quantities.set(f.id, v);
    } else if (f.type === "text") {
      if (typeof v !== "string" || !v.trim() || v.length > 500)
        invalid("Enter up to 500 characters.");
      else if (
        f.calendar &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
          !Number.isFinite(Date.parse(v)) ||
          new Date(v).toISOString().slice(0, 10) !== v ||
          v < new Date().toISOString().slice(0, 10))
      )
        invalid("Choose today or a future date (UTC).");
    } else {
      const selected = f.type === "multi_select" ? v : [v];
      if (
        !Array.isArray(selected) ||
        new Set(selected).size !== selected.length ||
        selected.some(
          (k) =>
            typeof k !== "string" || !f.options?.some((o) => o.value === k),
        )
      )
        invalid("Choose from the available options.");
    }
  }
  const d = c.manual.decision;
  if (!errors.length && d) {
    const yes = (quantities.get(d.field) ?? 0) >= d.minimum;
    const tiers = d.tiers ?? [];
    const index =
      tiers.filter((t) => t.minimum <= (quantities.get(d.field) ?? 0)).length -
      1;
    const tier = tiers[index];
    const match = tier ?? (yes ? d.above : d.below);
    decisions.push({
      id: tier ? "tier" + index : yes ? "above" : "below",
      outcomeType:
        c.results.kind === "recommendation"
          ? "recommend"
          : (tier?.eligible ?? yes)
            ? "eligible"
            : "ineligible",
      label: match.label,
      explanation: match.explanation,
      priceDelta: 0,
    });
  } else if (!errors.length) {
    line(c.manual.feeLabel, c.pricing.baseFee);
    for (const f of c.fields) {
      const factor = f.chargeBy ? (quantities.get(f.chargeBy) ?? 0) : 1;
      const value = inputs[f.id];
      const count = (quantities.get(f.id) ?? 0) * factor;
      if (f.rate)
        line(
          f.label + " × " + Number(count.toFixed(4)),
          multiplyMoney(count, f.rate),
        );
      for (const o of f.options ?? [])
        if (
          value === o.value ||
          (Array.isArray(value) && value.includes(o.value))
        )
          line(
            o.label + (f.chargeBy ? " × " + factor : ""),
            multiplyMoney(factor, o.priceDelta ?? 0),
          );
    }
  }
  return {
    isSample: true,
    sideEffectsRecorded: false,
    currency: c.currency,
    subtotal: total,
    total,
    rangeMin: null,
    rangeMax: null,
    breakdown: lines,
    validationErrors: errors,
    visibleFieldIds: c.fields.map((f) => f.id),
    visibleSectionIds: [],
    derivedValues: {},
    decisions,
  };
}
