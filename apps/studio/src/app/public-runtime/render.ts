export type Field = {
  id: string;
  label: string;
  type: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: unknown;
  options?: { value: string; label: string }[];
};
export type PublicProjection = {
  slug: string;
  name: string;
  versionChecksum: string;
  isPreview: boolean;
  config: {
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
      headline?: string;
      ctaLabel?: string;
      showBreakdown?: boolean;
      showRange?: boolean;
    };
    leadCapture?: { enabled?: boolean; consentText?: string };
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
function field(value: Field, index: number) {
  const id = "field-" + index,
    name = escape(value.id),
    label = escape(value.label),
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
    input = `<select ${common}><option value="">Choose an option</option>${options.map((option) => `<option value="${escape(option.value)}" ${initial === option.value ? "selected" : ""}>${escape(option.label)}</option>`).join("")}</select>`;
  else if (value.type === "radio" || value.type === "multi_select")
    input = `<div role="group" aria-labelledby="${id}-label">${options.map((option, n) => `<label class="choice"><input ${n === 0 ? `id="${id}"` : ""} data-field="${name}" type="${value.type === "radio" ? "radio" : "checkbox"}" name="${name}" value="${escape(option.value)}" ${initial === option.value || (Array.isArray(initial) && initial.includes(option.value)) ? "checked" : ""}>${escape(option.label)}</label>`).join("")}</div>`;
  else
    input = `<input ${common} type="${value.type === "number" || value.type === "range" ? value.type : "text"}" ${number("min")}${number("max")} ${value.type === "number" ? 'step="any"' : ""} ${value.type === "range" ? number("step") : ""} maxlength="500" value="${escape(typeof initial === "string" || typeof initial === "number" ? initial : "")}">`;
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
      return `<fieldset data-section="${escape(section.id)}"><legend${section.title === data.name ? " hidden" : ""}>${escape(section.title)}</legend>${section.description ? `<p>${escape(section.description)}</p>` : ""}${selected.map(({ f, i }) => field(f, i)).join("")}</fieldset>`;
    })
    .join("");
  const remaining = fields
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => !used.has(f.id))
    .map(({ f, i }) => field(f, i))
    .join("");
  // Ship display configuration only. Prices/rules, account state and SDKs stay out of the runtime.
  const client = {
    geo,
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
  return `<!doctype html><html lang="${locale}" dir="${["ur", "ar"].includes(locale) ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(data.name)} | BuildKit</title><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-icon.png"><link rel="stylesheet" href="/widget.css"><style nonce="${nonce}">:root{--brand:${primary};--accent:${accent}}</style><script nonce="${nonce}" src="/widget-runtime.js" defer></script></head><body><main><div class="widget-head"><header>${logo}<p class="eyebrow">${data.isPreview ? "Private review - no submissions or analytics" : "Instant estimate"}</p><h1>${escape(data.name)}</h1><p>Adjust the details below to get your personalized estimate.</p></header><div class="toolbar"><div class="widget-language" tabindex="0" role="group" aria-label="Language" aria-describedby="widget-language-tip"><label><span>Language <strong>Coming soon</strong></span><select id="locale" disabled><option value="en">English</option><option value="ur" ${locale === "ur" ? "selected" : ""}>Urdu</option><option value="ar" ${locale === "ar" ? "selected" : ""}>Arabic</option><option value="es" ${locale === "es" ? "selected" : ""}>Español</option><option value="nl" ${locale === "nl" ? "selected" : ""}>Nederlands</option></select></label><span role="tooltip" id="widget-language-tip">Switching languages on published tools is coming soon.</span></div></div></div><div class="layout"><section class="card"><span class="step">01 · YOUR DETAILS</span><h2>Estimate details</h2><form id="estimate" novalidate>${sections}${remaining}<button id="calculate" type="submit">Calculate estimate <span aria-hidden="true">→</span></button></form><noscript>JavaScript is required to calculate and send a request.</noscript></section><aside class="card summary"><span class="step">02 · YOUR ESTIMATE</span><h2 id="result-title">${escape(results.headline ?? "Your estimate")}</h2><p id="empty-result">Your total and breakdown will appear here after you calculate.</p><output id="total" aria-live="polite"></output><p id="range"></p><ul id="breakdown"></ul><div id="decisions"></div><fieldset id="addons" hidden><legend>Optional additions</legend></fieldset><form id="contact" hidden><h3>${escape(results.ctaLabel ?? "Request your quote")}</h3><label>Your name<input id="name" autocomplete="name" maxlength="120" required></label><label>Email or phone<input id="contact-value" autocomplete="email" maxlength="160" required></label><label class="choice"><input id="consent" type="checkbox" required>${escape(lead.consentText ?? "I agree to be contacted regarding this estimate.")}</label><label class="trap" aria-hidden="true">Website<input id="website" tabindex="-1" autocomplete="off"></label><button type="submit">Send my request</button></form><section id="receipt" hidden><h3>Request received</h3><p id="receipt-code"></p><a id="whatsapp" hidden rel="noopener noreferrer" target="_blank">Continue on WhatsApp</a></section><p id="feedback" role="status" aria-live="polite"></p><p id="failure" role="alert"></p><button id="reload" type="button" hidden>Load updated estimate</button></aside></div>${data.isPreview ? "" : '<details class="privacy"><summary>Privacy &amp; analytics</summary><p>First calculation attempts, successful estimates and requests are counted separately by source, device type and available country. These counters do not include your contact details or answers.</p><label class="choice"><input id="analytics" type="checkbox">Share optional page views and early form interactions</label></details>'}${branding.showPoweredBy !== false ? "<footer>Thoughtfully powered by <strong>BuildKit</strong></footer>" : ""}</main><script nonce="${nonce}" id="widget-config" type="application/json">${json}</script></body></html>`;
}
export function unavailable(status: number) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Estimate unavailable</title><link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/apple-icon.png"><link rel="stylesheet" href="/widget.css"></head><body><main><section class="card"><p class="eyebrow">BuildKit</p><h1>${status === 404 ? "This estimate is no longer available" : "We could not load this estimate"}</h1><p>${status === 404 ? "The business may have updated or unpublished it. Please ask them for the latest link." : "Please try again shortly. Your details have not been submitted."}</p><a href="">Try again</a></section></main></body></html>`;
}
