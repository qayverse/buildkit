import { evaluateManual } from "./manual";
import type { UniversalWidgetConfig } from "../widgets/universal-widget.schema";
import type { AddonOfferDto } from "../common/contracts";
import { addMoney, roundDecimal } from "../rules/decimal";
import {
  evaluateWidgetRules,
  type RulesWidgetConfig,
} from "../rules/rules-engine";
export function evaluateWithAddons(params: {
  config: Record<string, unknown>;
  inputs: Record<string, unknown>;
  acceptedAddonIds: string[];
  declinedAddonIds: string[];
}) {
  let rulesConfig = params.config as unknown as RulesWidgetConfig;
  const wedding = params.config.wedding === true;
  const errors: { fieldId: string; message: string }[] = [];
  if (wedding) {
    const { date, guests, extras = [] } = params.inputs;
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Karachi",
    }).format(new Date());
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date < today
    )
      errors.push({
        fieldId: "date",
        message: "Choose today or a future event date.",
      });
    if (
      typeof guests !== "number" ||
      !Number.isInteger(guests) ||
      guests < 150 ||
      guests > 800
    )
      errors.push({
        fieldId: "guests",
        message:
          Number(guests) > 800
            ? "For more than 800 guests contact the venue directly."
            : "Enter at least 150 guests, using a whole number.",
      });
    const fields = rulesConfig.fields ?? [];
    for (const id of ["event", "slot", "menu", "extras"]) {
      const options = fields.find((f) => f.id === id)?.options ?? [];
      const selected = id === "extras" ? extras : [params.inputs[id]];
      if (
        !Array.isArray(selected) ||
        new Set(selected).size !== selected.length ||
        selected.some((v) => !options.some((o) => o.value === v))
      )
        errors.push({
          fieldId: id,
          message: "Choose an available " + id + " option.",
        });
    }
    const rate = fields
      .find((f) => f.id === "menu")
      ?.options?.find((o) => o.value === params.inputs.menu)?.priceDelta;
    if (!rate || rate < 0)
      errors.push({ fieldId: "menu", message: "Select a priced menu." });
    rulesConfig = {
      ...rulesConfig,
      pricing: {
        ...rulesConfig.pricing,
        mode: "per_unit",
        unitFieldId: "guests",
        unitRate: rate ?? 0,
      },
      fields: fields.map((f) =>
        f.id === "menu"
          ? { ...f, options: f.options?.map((o) => ({ ...o, priceDelta: 0 })) }
          : f,
      ),
    };
  }
  const config = params.config as UniversalWidgetConfig;
  const baseEval = config.manual
    ? evaluateManual({ ...config, manual: config.manual }, params.inputs)
    : evaluateWidgetRules(rulesConfig, params.inputs);
  if (wedding) {
    baseEval.validationErrors.unshift(...errors);
    for (const line of baseEval.breakdown) {
      if (line.label === "Base fee") line.label = "Hall hire";
      else if (line.label.startsWith("Guests ("))
        line.label =
          String(params.inputs.menu) +
          " menu × " +
          String(params.inputs.guests);
    }
  }
  const decimals = rulesConfig.pricing?.decimals ?? 2;
  const rounding = rulesConfig.pricing?.roundingMode ?? "half_up";

  const acceptedSet = new Set(params.acceptedAddonIds);
  const declinedSet = new Set(params.declinedAddonIds);

  // Separate FR-19 add-on rules from base total so add-ons are only charged if accepted and not declined
  let adjustedTotal = baseEval.total;
  const adjustedBreakdown = [...baseEval.breakdown];
  const addonOffers: AddonOfferDto[] = [];

  for (const d of baseEval.decisions) {
    if (d.outcomeType !== "addon") continue;
    const accepted = acceptedSet.has(d.id) && !declinedSet.has(d.id);
    const declined = declinedSet.has(d.id);

    // evaluateWidgetRules already added d.priceDelta when condition matched; remove if not accepted
    if (!accepted && d.priceDelta !== 0) {
      adjustedTotal = roundDecimal(
        addMoney(adjustedTotal, -d.priceDelta, decimals),
        decimals,
        rounding,
      );
      const idx = adjustedBreakdown.findIndex((b) => b.label === d.label);
      if (idx >= 0) adjustedBreakdown.splice(idx, 1);
    }

    addonOffers.push({
      id: d.id,
      label: d.label,
      explanation: d.explanation,
      priceDelta: d.priceDelta,
      accepted,
      declined,
    });
  }

  const results = params.config.results;
  const kind =
    results && typeof results === "object" && "kind" in results
      ? results.kind
      : undefined;
  const decision = kind === "eligibility" || kind === "recommendation";
  const matches = baseEval.decisions.filter(
    (item) => item.outcomeType !== "addon",
  );
  if (decision && matches.length !== 1 && !baseEval.validationErrors.length)
    baseEval.validationErrors.push({
      fieldId: "_form",
      message:
        "We couldn't find a single matching result. Please contact the business.",
    });
  const outcome =
    decision && matches.length === 1
      ? matches[0]!.label + " — " + matches[0]!.explanation
      : null;
  const spread = rulesConfig.pricing?.rangeSpreadPercent ?? 0;
  return {
    ...baseEval,
    outcome,
    rangeMin:
      baseEval.rangeMin === null
        ? null
        : roundDecimal(adjustedTotal * (1 - spread / 100), decimals, rounding),
    rangeMax:
      baseEval.rangeMax === null
        ? null
        : roundDecimal(adjustedTotal * (1 + spread / 100), decimals, rounding),
    subtotal: decision ? 0 : adjustedTotal,
    total: decision ? 0 : adjustedTotal,
    breakdown: decision ? [] : adjustedBreakdown,
    addonOffers,
  };
}
