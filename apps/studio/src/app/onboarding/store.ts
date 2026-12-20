import {
  empty,
  ids,
  models,
  channels,
  question,
  priced,
  readSetup,
  type Setup,
  currencies,
  countries,
  zones,
} from "./discovery";

export const isId = (s: string) =>
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
export type Session = {
  updatedAt: string;
  workspaceId: string;
  id: string;
  answers: { studio?: Setup };
  revision: number;
  status: string;
  expiresAt: string;
  recommendations: { templateId: string }[];
};
export class Failure extends Error {
  constructor(
    public status: number,
    public code?: string,
  ) {
    super("Setup unavailable");
  }
}
export function reason(e: unknown) {
  if (e instanceof Failure) {
    if (e.status === 400 && e.code === "RATE_BINDING_REVIEW_REQUIRED")
      return "These rates could not be mapped safely. Use unique matching option labels or one unrestricted rate for per-unit pricing. Review formula and tiered prices in the builder. Nothing was applied.";
    if (e.status === 402)
      return "Your current plan capacity has been reached. Review usage and upgrade options in workspace billing.";
    if (e.status === 401)
      return "Your session expired. Sign in again to continue.";
    if (e.status === 403)
      return "Your workspace role does not allow this action. Ask an owner or admin for editing access.";
    if (e.status === 404)
      return "This workspace isn’t available to your account. Choose one of your workspaces or create a new one.";
    if (e.status === 410)
      return "This setup has expired. Start a new setup from Workspaces.";
    if ([409, 412].includes(e.status))
      return "A newer version exists. Reload the saved version before editing.";
    if (e.status === 400) return "Check the details and try again.";
    if (e.status === 429)
      return "Too many changes in a short time. Wait a minute, then reload the latest saved data.";
    if (e.status === 503)
      return "The workspace service is temporarily unavailable. Retry to load your saved data.";
  }
  return "Couldn’t access your workspace. Check your connection and try again.";
}
export async function api<T>(
  path: string,
  method = "GET",
  data?: object,
  revision?: number,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/workspaces" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(revision ? { "If-Match": '"' + revision + '"' } : {}),
    },
    body: JSON.stringify(data),
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(16000)])
      : AbortSignal.timeout(16000),
  });
  if (!res.ok) {
    let code: string | undefined;
    try {
      const body: unknown = await res.json();
      if (body && typeof body === "object" && "error" in body) {
        const error = body.error;
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          typeof error.code === "string"
        )
          code = error.code;
      }
    } catch {
      /* Status-based errors still work for empty/non-JSON responses. */
    }
    throw new Failure(res.status, code);
  }
  return res.json();
}
export type RecordState = {
  setup: Setup;
  revision: number;
  id: string;
  order?: string[];
};
function state(session: Session): RecordState {
  if (
    !isId(session.id) ||
    session.status !== "in_progress" ||
    !session.answers.studio ||
    !Number.isSafeInteger(session.revision)
  )
    throw new Failure(409);
  return {
    setup: readSetup(session.answers.studio),
    revision: session.revision,
    id: session.id,
    order: session.recommendations
      .map((r) => r.templateId)
      .filter((id) => ids.includes(id)),
  };
}
export async function load(
  workspace: string | null,
  session: string | null,
): Promise<RecordState> {
  if (workspace === null) throw new Failure(401);
  if (!isId(workspace) || (session !== null && !isId(session)))
    throw new Failure(404);
  if (session)
    return state(
      await api<Session>("/" + workspace + "/discovery-sessions/" + session),
    );
  const info = await api<{
    legalName: string;
    industryId: string;
    countryCode: string;
    timezone: string;
    profile: { currency: string };
  }>("/" + workspace + "/profile");
  return {
    id: "",
    revision: 0,
    setup: {
      ...empty,
      business: info.legalName.slice(0, 60),
      industry: info.industryId ?? "",
      country: countries.includes(info.countryCode) ? info.countryCode : "US",
      timezone: zones.includes(info.timezone) ? info.timezone : "UTC",
      currency: currencies.includes(info.profile?.currency)
        ? info.profile.currency
        : "USD",
    },
  };
}
export async function persist(
  workspace: string | null,
  prev: RecordState,
  s: Setup,
  finish = false,
): Promise<RecordState> {
  if (!workspace || !isId(workspace)) throw new Failure(401);
  const path = "/" + workspace + "/discovery-sessions";
  const answers: Record<string, unknown> = {
    studio: {
      ...s,
      ...(ids[s.template]
        ? {
            templateId: ids[s.template],
            templateVersion:
              ids[s.template] === "solar-estimator" ? "1.0.0" : "1.1.0",
          }
        : {}),
    },
    industryId: s.industry || null,
    goal: s.goal || null,
    pricingModel: priced(s)
      ? ["per_unit", "tiered", "package"][models.indexOf(s.model)]
      : null,
    leadChannel: ["email", "whatsapp", "both"][channels.indexOf(s.channel)],
    whatsappNumber: s.phone || null,
    hasRateCard: !!s.source,
    hasSetupFee: null,
    includesVenue: null,
    offersBatteries: null,
    express: null,
    volume: null,
    fixed: null,
    custom: null,
  };
  const node = question(s);
  if (node && s.answer) answers[node[3]] = s.answer === "Yes";
  const payload = {
    answers,
    industryId: s.industry || null,
    rateCardUploadRequested: !!s.source,
  };
  const next = state(
    prev.id
      ? await api<Session>(
          path + "/" + prev.id,
          "PATCH",
          { ...payload, recommendedTemplateId: ids[s.template] ?? null },
          prev.revision,
        )
      : await api<Session>(path, "POST", payload),
  );
  if (!prev.id)
    history.replaceState(
      null,
      "",
      "/onboarding?workspace=" + workspace + "&session=" + next.id,
    );
  if (finish) {
    const result = await api<{ session: Session; widget: { id: string } }>(
      path + "/" + next.id + "/complete",
      "POST",
      {
        templateId: ids[s.template],
        widgetName: s.name.trim(),
        widgetSlug: ids[s.template] + "-" + next.id.slice(0, 12),
        legalName: s.business.trim(),
        industryId: s.industry,
        countryCode: s.country,
        timezone: s.timezone,
        currency: s.currency,
        whatsappNumber: s.phone || undefined,
      },
      next.revision,
    );
    if (result.session.status !== "completed" || !result.widget.id)
      throw Error();
  }
  return next;
}
