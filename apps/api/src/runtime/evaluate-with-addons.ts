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

  return {
    ...baseEval,
    subtotal: adjustedTotal,
    total: adjustedTotal,
    breakdown: adjustedBreakdown,
    addonOffers,
  };
}

