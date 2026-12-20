import { templates, valid, type Draft } from "../model";

export const industries = [
  [
    "printing",
    "Printing & packaging",
    "Do you charge a setup fee?",
    "hasSetupFee",
  ],
  [
    "events",
    "Events & catering",
    "Does your quote include the venue?",
    "includesVenue",
  ],
  [
    "solar",
    "Solar & energy",
    "Do you offer battery backup?",
    "offersBatteries",
  ],
  [
    "logistics",
    "Logistics & shipping",
    "Do you offer express delivery?",
    "express",
  ],
  ["retail", "Retail & e-commerce", "Do you offer volume discounts?", "volume"],
  [
    "services",
    "Professional services",
    "Do you offer fixed packages?",
    "fixed",
  ],
  ["other", "Other", "Do you take custom orders?", "custom"],
];
export const objectives = [
  ["quote", "Give an instant quote", "Show what a job will cost."],
  ["estimate", "Estimate a cost", "Help customers plan a budget."],
  ["recommend", "Recommend a product", "Match an option to a budget."],
  ["eligibility", "Check eligibility", "Check a minimum order."],
];
export const models = ["Per unit", "Volume tiers", "Fixed packages"];
export const channels = ["Email", "WhatsApp", "Email and WhatsApp"];
export const colors = [
  "#6143d9",
  "#126457",
  "#164aa3",
  "#ad364f",
  "#25324a",
  "#ad560d",
];
export const countries =
  "AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW".split(
    " ",
  );
const region = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (id: string) => region.of(id) ?? id;
export const currencies = Intl.supportedValuesOf("currency");
export const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")];
export const ids = [
  "printing-quote",
  "event-budget",
  "shipping-estimate",
  "product-finder",
  "eligibility-check",
  "product-pricing",
  "solar-estimator",
];
const fit = [
  "printing",
  "events",
  "logistics",
  "retail",
  "services",
  "retail",
  "solar",
];
const goal = [
  "quote",
  "quote",
  "estimate",
  "recommend",
  "eligibility",
  "estimate",
  "quote",
];
export const steps = [
  "Welcome",
  "Business",
  "Objectives",
  "Template",
  "Brand",
  "Rates",
  "Review",
];
export const empty = {
  version: 1,
  step: 0,
  business: "",
  industry: "",
  country: "US",
  currency: "USD",
  timezone: "UTC",
  goal: "",
  answer: "",
  model: models[0],
  channel: channels[0],
  phone: "",
  color: colors[0],
  textColor: "auto",
  brand: "",
  name: "",
  template: -1,
  solarPricing: "",
  rate: "",
  fee: "0",
  source: "",
  rows: [] as string[][],
  row: -1,
};
export type Setup = typeof empty;
export const priced = (s: Setup) => s.goal === "quote" || s.goal === "estimate";
export const charging = (s: Setup) => ![3, 4].includes(s.template);
export const question = (s: Setup) =>
  industries.find((i) => i[0] === s.industry);
export function rank(s: Setup, remote?: string[]) {
  return ids
    .map((id, index) => ({
      index,
      industryFit: fit[index] === s.industry,
      id,
      score:
        (goal[index] === s.goal ? 50 : 0) +
        (fit[index] === s.industry ? 30 : 0) +
        (priced(s) && s.model === models[2] && [1, 3].includes(index) ? 10 : 0),
    }))
    .filter((x) => !remote || remote.includes(x.id))
    .sort((a, b) =>
      remote
        ? remote.indexOf(a.id) - remote.indexOf(b.id)
        : b.score - a.score || a.id.localeCompare(b.id),
    );
}
export function choose(index: number): Partial<Setup> {
  return {
    template: index,
    solarPricing: "",
    name: templates[index]?.title ?? "",
    rate: "",
    fee: "0",
    row: -1,
    source: "",
    rows: [],
  };
}
export function draft(s: Setup): Draft {
  return {
    name: s.name.trim(),
    industry: question(s)?.[1] ?? "",
    business: s.business.trim(),
    template: s.template,
    rate: s.rate,
    fee: s.fee,
    step: 3,
    currency: s.currency,
  };
}
export function issue(s: Setup, n = s.step) {
  if (n === 1) {
    if (!s.business.trim() || s.business.trim().length > 60)
      return "Enter a business name of up to 60 characters.";
    if (!question(s)) return "Choose your industry.";
    if (
      !countries.includes(s.country) ||
      !currencies.includes(s.currency) ||
      !zones.includes(s.timezone)
    )
      return "Choose your country, currency and time zone.";
  }
  if (n === 2) {
    if (!objectives.some((x) => x[0] === s.goal))
      return "Choose a customer objective.";
    if (!["Yes", "No"].includes(s.answer))
      return "Answer the question about your business.";
    if (s.channel !== channels[0] && !/^\+[1-9]\d{6,14}$/.test(s.phone))
      return "Enter the WhatsApp number with country code, for example +923001234567.";
  }
  if (n === 3 && !ids[s.template]) return "Choose a template to continue.";
  if (n === 4 && (!s.name.trim() || !/^#[0-9a-f]{6}$/i.test(s.color)))
    return "Enter a tool name and choose a brand color.";
  if (
    (n === 5 || n === 6) &&
    s.template === 6 &&
    s.solarPricing !== "bill-and-backup"
  )
    return "Confirm both solar rates on the Rates step.";
  if (n === 5) {
    if (s.rows.length && (!Number.isInteger(s.row) || !s.rows[s.row]))
      return "Select a rate to use or remove the rate card.";
    if (!valid(draft(s)))
      return s.template === 4
        ? "Enter a whole number from 1 to 999,999."
        : "Enter a positive rate and a non-negative fee. Use up to six digits and two decimal places.";
  }
  return "";
}
export function readSetup(value: unknown): Setup {
  if (!value || typeof value !== "object") throw Error("Invalid setup");
  const s = { ...empty, ...value };
  if (
    Object.keys(empty).some(
      (k) => typeof Reflect.get(s, k) !== typeof Reflect.get(empty, k),
    ) ||
    s.version !== 1 ||
    !Number.isInteger(s.step) ||
    !steps[s.step] ||
    !Number.isInteger(s.template) ||
    s.template < -1 ||
    s.template >= templates.length ||
    !Array.isArray(s.rows) ||
    s.rows.length > 100 ||
    s.rows.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== 3 ||
        row.some((v) => typeof v !== "string"),
    ) ||
    !/^#[0-9a-f]{6}$/i.test(s.color) ||
    !countries.includes(s.country) ||
    !channels.includes(s.channel) ||
    !models.includes(s.model)
  )
    throw Error("Invalid setup");
  for (let i = 1; i < s.step; i++)
    if (issue(s, i)) throw Error("Incomplete setup");
  return s;
}
export function rates(text: string) {
  const [head, ...lines] = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  if (
    head.trim().toLowerCase() !== "name,rate,fee" ||
    !lines.length ||
    lines.length > 100
  )
    throw Error("Use the header name,rate,fee followed by 1–100 rows.");
  const names = new Set<string>();
  return lines.map((line, i) => {
    const parts = line.split(",").map((p) => p.trim());
    const [name, rate, fee] = parts;
    const amount = /^\d{1,6}(\.\d{1,2})?$/;
    if (
      parts.length !== 3 ||
      !name ||
      name.length > 60 ||
      /^[=+@-]|["\u0000-\u001f\uFFFD]/.test(name) ||
      names.has(name.toLowerCase()) ||
      !amount.test(rate) ||
      Number(rate) <= 0 ||
      !amount.test(fee)
    )
      throw Error(
        "Check row " +
          (i + 2) +
          ". Use a unique plain name, positive rate and non-negative fee.",
      );
    names.add(name.toLowerCase());
    return parts;
  });
}
