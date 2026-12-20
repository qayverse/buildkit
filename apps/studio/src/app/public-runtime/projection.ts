import type { Field, PublicProjection } from "./render";
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, max = 300) =>
  typeof v === "string" && v.length <= max ? v : undefined;
const finite = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
export function readProjection(
  value: unknown,
  preview = false,
): PublicProjection {
  if (
    !record(value) ||
    !record(value.config) ||
    !Array.isArray(value.config.fields) ||
    value.config.fields.length > 50 ||
    typeof value.slug !== "string" ||
    typeof value.name !== "string" ||
    typeof value.versionChecksum !== "string" ||
    value.isPreview !== preview
  )
    throw Error("Invalid public projection");
  const c = value.config;
  const fields: Field[] = value.config.fields.map((raw) => {
    if (
      !record(raw) ||
      typeof raw.id !== "string" ||
      raw.id.length > 64 ||
      typeof raw.label !== "string" ||
      raw.label.length > 160 ||
      typeof raw.type !== "string" ||
      ![
        "number",
        "range",
        "select",
        "radio",
        "boolean",
        "text",
        "multi_select",
      ].includes(raw.type)
    )
      throw Error("Invalid public field");
    let options: { value: string; label: string }[] | undefined;
    if (raw.options !== undefined) {
      if (!Array.isArray(raw.options) || raw.options.length > 50) throw Error();
      options = raw.options.map((o) => {
        if (
          !record(o) ||
          typeof o.value !== "string" ||
          typeof o.label !== "string" ||
          o.value.length > 80 ||
          o.label.length > 120
        )
          throw Error();
        return {
          value: o.value,
          label: o.label,
          priceDelta: finite(o.priceDelta),
          description: text(o.description, 250),
        };
      });
    }
    return {
      id: raw.id,
      label: raw.label,
      type: raw.type,
      calendar:
        raw.calendar === true || (c.wedding === true && raw.id === "date"),
      chargeBy: c.manual ? text(raw.chargeBy, 64) : undefined,
      required: raw.required === true,
      min: finite(raw.min),
      max: finite(raw.max),
      step: finite(raw.step),
      defaultValue: raw.defaultValue,
      options,
    };
  });
  const sections: NonNullable<PublicProjection["config"]["sections"]> = [];
  if (c.sections !== undefined) {
    if (!Array.isArray(c.sections) || c.sections.length > 20) throw Error();
    for (const s of c.sections) {
      if (
        !record(s) ||
        typeof s.id !== "string" ||
        typeof s.title !== "string" ||
        !Array.isArray(s.fieldIds) ||
        !s.fieldIds.every((id): id is string => typeof id === "string")
      )
        throw Error();
      sections.push({
        id: s.id,
        title: s.title,
        description: text(s.description),
        fieldIds: s.fieldIds,
      });
    }
  }
  const branding = record(c.branding) ? c.branding : {},
    results = record(c.results) ? c.results : {},
    lead = record(c.leadCapture) ? c.leadCapture : {};
  return {
    slug: value.slug,
    name: value.name,
    versionChecksum: value.versionChecksum,
    isPreview: preview,
    config: {
      wedding: c.wedding === true,
      fields,
      sections,
      currency: text(c.currency, 3),
      locale: text(c.locale, 5),
      branding: {
        primaryColor: text(branding.primaryColor, 7),
        accentColor: text(branding.accentColor, 7),
        logoUrl: text(branding.logoUrl, 500),
        showPoweredBy: branding.showPoweredBy !== false,
      },
      results: {
        kind:
          results.kind === "recommendation" || results.kind === "eligibility"
            ? results.kind
            : undefined,
        headline: text(results.headline, 160),
        ctaLabel: text(results.ctaLabel, 80),
        showBreakdown: results.showBreakdown !== false,
        showRange: results.showRange === true,
      },
      leadCapture: {
        enabled: lead.enabled !== false,
        direct: lead.direct === true,
        form: lead.channel !== "whatsapp",
        whatsapp:
          !value.isPreview &&
          lead.enabled !== false &&
          (lead.channel === "both" || lead.channel === "whatsapp") &&
          typeof lead.whatsappNumber === "string" &&
          /^[1-9]\d{5,14}$/.test(lead.whatsappNumber.replace(/[+ ()-]/g, "")),
        consentText: text(lead.consentText),
      },
    },
  };
}
