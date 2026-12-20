// Only evaluate new releases. Existing live snapshots can still be shared.
export function releaseHold(templateId?: string) {
  if (templateId === "solar-estimator")
    return "Private example only. The sample electricity bill does not establish installation costs.";
  if (templateId === "product-finder" || templateId === "eligibility-check")
    return "Private example only. The public price display cannot show this decision accurately yet.";
  return "";
}
