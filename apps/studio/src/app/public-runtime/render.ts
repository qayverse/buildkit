import { optionPrice, questionLabel } from "./option-price";
export type Field = {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  calendar?: boolean;
  chargeBy?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: unknown;
  options?: {
    value: string;
    label: string;
    priceDelta?: number;
    description?: string;
  }[];
};
export type PublicProjection = {
  slug: string;
  name: string;
  versionChecksum: string;
  isPreview: boolean;
  config: {
    wedding?: boolean;
    fields: Field[];
    currency?: string;
    locale?: string;
    sections?: {
      id: string;
      title: string;
      description?: string;
      fieldIds: string[];
    }[];
    branding?: {
      primaryColor?: string;
      accentColor?: string;
      logoUrl?: string;
      showPoweredBy?: boolean;
    };
    results?: {
      kind?: string;
      headline?: string;
      ctaLabel?: string;
      showBreakdown?: boolean;
      showRange?: boolean;
    };
    leadCapture?: {
      direct?: boolean;
      form?: boolean;
      whatsapp?: boolean;
      enabled?: boolean;
      consentText?: string;
    };
  };
};
const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );
function field(
  value: Field,
  index: number,
  config: PublicProjection["config"],
) {
  const price = (amount?: number) =>
    escape(
      optionPrice(
        amount,
        config.currency,
        value.chargeBy,
        config.fields,
        !!config.wedding && value.id === "menu",
      ),
    );
  const id = "field-" + index,
    name = escape(value.id),
    label = escape(questionLabel(value.label, !!config.wedding)),
    initial = value.defaultValue;
  const number = (key: "min" | "max" | "step") =>
    typeof value[key] === "number" && Number.isFinite(value[key])
      ? ` ${key}="${value[key]}"`
      : "";
  const common = `data-field="${name}" id="${id}" aria-describedby="${id}-error"`;
  const options = value.options ?? [];
  let input: string;
  if (value.type === "boolean")
    input = `<input type="checkbox" ${common} ${initial === true ? "checked" : ""}>`;
  else if (value.type === "select")
    input = `<select ${common}><option value="">Choose an option</option>${options.map((option) => `<option value="${escape(option.value)}" ${initial === option.value ? "selected" : ""}>${escape([option.label, optionPrice(option.priceDelta, config.currency, value.chargeBy, config.fields)].filter(Boolean).join(" · "))}</option>`).join("")}</select>`;
  else if (value.type === "radio" || value.type === "multi_select")
    input = `<div class="quote-options" role="group" aria-labelledby="${id}-label">${options.map((option, n) => `<label class="choice"><input ${n === 0 ? `id="${id}"` : ""} data-field="${name}" type="${value.type === "radio" ? "radio" : "checkbox"}" name="${name}" value="${escape(option.value)}" ${initial === option.value || (Array.isArray(initial) && initial.includes(option.value)) ? "checked" : ""}><span class="quote-option-name">${escape(option.label)}${option.description ? `<small>${escape(option.description)}</small>` : ""}</span>${option.priceDelta ? `<strong class="quote-option-price">${price(option.priceDelta)}</strong>` : ""}</label>`).join("")}</div>`;
  else
    input = `<input ${common} type="${value.type === "number" || value.type === "range" ? value.type : value.calendar ? "date" : "text"}" ${number("min")}${number("max")} ${value.type === "number" ? 'step="any"' : ""} ${value.type === "range" ? number("step") : ""} maxlength="500" value="${escape(typeof initial === "string" || typeof initial === "number" ? initial : "")}">`;
  return `<div class="field" data-row="${name}"><label id="${id}-label" for="${id}">${label}${value.required ? ' <span aria-label="required">*</span>' : ""}</label>${input}<small id="${id}-error" class="error"></small></div>`;
}
export function renderWidget(
  data: PublicProjection,
  api: string,
  nonce: string,
  previewToken?: string,
  geo?: string,
) {
  const fields = data.config.fields;
  const configuredLocale = data.config.locale ?? "en";
  const locale = ["en", "ur", "ar", "es", "nl"].includes(configuredLocale)
    ? configuredLocale
    : "en";
  const branding = data.config.branding ?? {},
    results = data.config.results ?? {},
    lead = data.config.leadCapture ?? {};
  const primary = /^#[0-9a-f]{6}$/i.test(branding.primaryColor ?? "")
    ? branding.primaryColor
    : "#29224c";
  const accent = /^#[0-9a-f]{6}$/i.test(branding.accentColor ?? "")
    ? branding.accentColor
    : "#6750d9";
  const logo =
    typeof branding.logoUrl === "string" &&
    branding.logoUrl.startsWith("https://")
      ? `<img class="logo" src="${escape(branding.logoUrl)}" alt="" referrerpolicy="no-referrer">`
      : "";
  const used = new Set<string>();
  const sections = (data.config.sections ?? [])
    .map((section) => {
      const selected = fields
        .map((f, i) => ({ f, i }))
        .filter(({ f }) => section.fieldIds.includes(f.id) && !used.has(f.id));
      selected.forEach(({ f }) => used.add(f.id));
      return `<fieldset data-section="${escape(section.id)}"><legend${section.title === data.name ? " hidden" : ""}>${escape(section.title)}</legend>${section.description ? `<p>${escape(section.description)}</p>` : ""}${selected.map(({ f, i }) => field(f, i, data.config)).join("")}</fieldset>`;
    })
    .join("");
  const remaining = fields
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => !used.has(f.id))
    .map(({ f, i }) => field(f, i, data.config))
    .join("");
  // Ship display configuration only. Calculation rules, account state and SDKs stay out of the runtime.
  const client = {
    geo,
    wedding: data.config.wedding
      ? {
          menu: fields.find((f) => f.id === "menu")?.options ?? [],
          extras: fields.find((f) => f.id === "extras")?.options ?? [],
        }
      : undefined,
    slug: data.slug,
    locale,
    preview: data.isPreview,
    route: data.isPreview
      ? "previews/" + encodeURIComponent(previewToken ?? "")
      : "widgets/" + encodeURIComponent(data.slug),
    checksum: data.versionChecksum,
    api,
    fields: fields.map(({ id, type, defaultValue }) => ({
      id,
      type,
      defaultValue,
    })),
    results,
    lead: data.isPreview ? { ...lead, enabled: false } : lead,
  };
  const json = JSON.stringify(client)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const wedding = data.config.wedding;
  const decision = !!results.kind;
  return `<!doctype html><html lang="${locale}" dir="${["ur", "ar"].includes(locale) ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(data.name)} | BuildKit</title><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-icon.png"><link rel="stylesheet" href="/widget.css?v=choices2"><style nonce="${nonce}">:root{--brand:${primary};--accent:${accent}}</style><script nonce="${nonce}" src="/widget-runtime.js?v=choices2" defer></script></head><body><main><div class="widget-head"><header>${logo}<p class="eyebrow">${data.isPreview ? "Private review - no submissions or analytics" : decision ? "Quick check" : "Instant estimate"}</p><h1>${escape(data.name)}</h1><p>${decision ? "Answer the question to see your result and why it fits." : "Enter your details to see a price breakdown. You can adjust them and calculate again."}</p></header></div><div class="layout"><section class="card"><h2 class="section-title"><span aria-hidden="true">1</span>${wedding ? "Event details" : "Your details"}</h2><form id="estimate" novalidate>${sections}${remaining}<button id="calculate" type="submit">${decision ? "Show my result" : "Calculate estimate"} <span aria-hidden="true">→</span></button></form><noscript>JavaScript is required to calculate and send a request.</noscript></section><aside class="card summary"><h2 class="section-title" id="result-title"><span aria-hidden="true">${wedding ? 4 : 2}</span>${escape(results.headline ?? "Your estimate")}</h2><p id="empty-result"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 7h8M8 12h1m3 0h.1m3 0h1M8 16h1m3 0h.1m3 0h1"/></svg><strong>Ready when you are</strong>${decision ? "Your answer will appear here." : "Select Calculate estimate to see your total here."}</p><output id="total" aria-live="polite"></output><p id="range"></p><ul id="breakdown"></ul>${wedding ? '<p id="per-guest"></p><p class="venue-note">Estimated package only. The venue confirms availability, taxes and final charges. This does not reserve a date.</p>' : ""}<div id="decisions"></div><fieldset id="addons" hidden><legend>Optional additions</legend></fieldset><p id="solar-size" hidden></p>${lead.direct && lead.enabled !== false && !data.isPreview ? '<div id="quote-actions" hidden>' + (lead.whatsapp ? '<a id="direct-wa" target="_blank" rel="noopener noreferrer" hidden>Request a quote on WhatsApp ↗</a>' : "") + (lead.form ? '<button type="button" id="open-form" aria-expanded="false" aria-controls="contact">Request in Form</button>' : "") + "</div>" : ""}<form id="contact" hidden><h3>${escape(results.ctaLabel ?? "Request your quote")}</h3><label>Your name<input id="name" autocomplete="name" maxlength="120" required></label><label>${wedding ? "WhatsApp number with country code" : "Email or phone"}<input id="contact-value" autocomplete="email" maxlength="160" required></label>${wedding ? '<label>Note (optional)<input id="event-note" maxlength="500"></label>' : ""}<label class="choice"><input id="consent" type="checkbox" required>${escape(lead.consentText ?? "I agree to be contacted regarding this estimate.")}</label><label class="trap" aria-hidden="true">Website<input id="website" tabindex="-1" autocomplete="off"></label><button type="submit">Send my request</button>${!lead.direct && lead.whatsapp && !data.isPreview ? '<button type="submit" id="request-whatsapp">Request a quote on WhatsApp ↗</button><small>Both options save your enquiry. WhatsApp opens a prepared message for you to review and send.</small>' : ""}</form><section id="receipt" hidden><h3>Request received</h3><p id="receipt-code"></p><a id="whatsapp" hidden rel="noopener noreferrer" target="_blank">Continue on WhatsApp</a></section><p id="feedback" role="status" aria-live="polite"></p><p id="failure" role="alert"></p><button id="reload" type="button" hidden>Load updated estimate</button></aside></div><footer>${branding.showPoweredBy !== false ? "<span>Powered by <strong>BuildKit</strong></span>" : ""}${data.isPreview ? "" : '<button type="button" id="privacy-open" aria-haspopup="dialog">Privacy choices</button>'}</footer>${data.isPreview ? "" : '<dialog id="privacy" aria-labelledby="privacy-title"><h2 id="privacy-title">Privacy choices</h2><p>We count estimate attempts, successful calculations and requests by source, device and country when available. These counts exclude your answers and contact details.</p><label class="choice"><input id="analytics" type="checkbox" checked>Share page views and early form interactions</label><p>Sharing starts when you save this choice for this visit. You can turn it off at any time.</p><form method="dialog"><button>Save choices</button></form></dialog>'}</main><script nonce="${nonce}" id="widget-config" type="application/json">${json}</script></body></html>`;
}
export function unavailable(status: number) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Estimate unavailable</title><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-icon.png"><link rel="stylesheet" href="/widget.css"></head><body><main><section class="card"><p class="eyebrow">BuildKit</p><h1>${status === 404 ? "This estimate is no longer available" : "We could not load this estimate"}</h1><p>${status === 404 ? "The business may have updated or unpublished it. Please ask them for the latest link." : "Please try again shortly. Your details have not been submitted."}</p><a href="">Try again</a></section></main></body></html>`;
}
