// Only evaluate new releases. Existing live snapshots can still be shared.
export function releaseHold(
  templateId?: string,
  config?: Record<string, unknown>,
) {
  if (templateId === "solar-estimator")
    return "Private example only. The sample electricity bill does not establish installation costs.";
  if (templateId === "wedding-marquee" || config?.wedding === true) {
    const fields = Array.isArray(config?.fields) ? config.fields : [];
    const menu = fields.find((f) => f.id === "menu");
    const capture = config?.leadCapture;
    const pricing = config?.pricing;
    const expected = {
      date: "text",
      event: "select",
      slot: "select",
      guests: "number",
      menu: "radio",
      extras: "multi_select",
    };
    if (
      !pricing ||
      typeof pricing !== "object" ||
      !("mode" in pricing) ||
      pricing.mode !== "per_unit" ||
      !("baseFee" in pricing) ||
      typeof pricing.baseFee !== "number" ||
      pricing.baseFee < 0 ||
      !Object.entries(expected).every(
        ([id, type]) =>
          fields.filter((f) => f.id === id && f.type === type).length === 1,
      )
    )
      return "Restore the original event fields and check the hall charge before releasing.";
    for (const field of fields.filter((f) =>
      ["extras", "menu"].includes(f.id),
    )) {
      if (
        !Array.isArray(field.options) ||
        field.options.some(
          (o: { priceDelta?: number }) =>
            typeof o.priceDelta !== "number" || o.priceDelta < 0,
        )
      )
        return "Set a non-negative price for every menu and extra.";
    }
    if (
      !config?.wedding ||
      config.currency !== "PKR" ||
      !["date", "event", "slot", "guests", "menu", "extras"].every((id) =>
        fields.some((f) => f.id === id),
      ) ||
      !menu?.options?.length ||
      !menu.options.every(
        (o: { priceDelta?: number }) => (o.priceDelta ?? 0) > 0,
      )
    )
      return "Check the event questions, PKR currency and menu prices before publishing.";
    if (
      capture &&
      typeof capture === "object" &&
      (("channel" in capture && capture.channel === "inbox") ||
        ("enabled" in capture && capture.enabled === false))
    )
      return "";
    if (
      !capture ||
      typeof capture !== "object" ||
      !("whatsappNumber" in capture) ||
      !/^\+?[1-9]\d{9,14}$/.test(
        String(capture.whatsappNumber).replace(/[ ()-]/g, ""),
      ) ||
      !("channel" in capture) ||
      !["both", "whatsapp"].includes(String(capture.channel)) ||
      !("enabled" in capture) ||
      !capture.enabled
    )
      return "Enable enquiries and enter the venue’s WhatsApp number with country code in Appearance.";
  }
  const lead = config?.leadCapture;
  if (
    lead &&
    typeof lead === "object" &&
    "direct" in lead &&
    lead.direct &&
    "enabled" in lead &&
    lead.enabled &&
    "channel" in lead &&
    lead.channel !== "inbox" &&
    (!("whatsappNumber" in lead) ||
      !/^\+?[1-9]\d{9,14}$/.test(
        String(lead.whatsappNumber).replace(/[ ()-]/g, ""),
      ))
  )
    return "Add a WhatsApp number with country code in Appearance or select Form only.";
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
