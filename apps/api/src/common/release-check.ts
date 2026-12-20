// Only evaluate new releases. Existing live snapshots can still be shared.
export function releaseHold(
  templateId?: string,
  config?: Record<string, unknown>,
) {
  if (templateId === "solar-estimator")
    return "Private example only. The sample electricity bill does not establish installation costs.";
  const result = config?.results;
  if (
    result &&
    typeof result === "object" &&
    "kind" in result &&
    (result.kind === "recommendation" || result.kind === "eligibility") &&
    Array.isArray(config?.decisionRules) &&
    config.decisionRules.length
  )
    return "";
  if (templateId === "product-finder" || templateId === "eligibility-check")
    return "Private example only. The public price display cannot show this decision accurately yet.";
  return "";
}
