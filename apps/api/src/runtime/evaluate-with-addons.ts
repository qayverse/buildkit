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
  const rulesConfig = params.config as unknown as RulesWidgetConfig;
  const baseEval = evaluateWidgetRules(rulesConfig, params.inputs);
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
