import { initial, readWorkspace, storageKey } from "../model";
import {
  draft,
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

import { setupKey } from "../model";
export { setupKey };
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
  constructor(public status: number) {
    super("Setup unavailable");
  }
}
export function reason(e: unknown) {
  if (e instanceof Failure) {
    if (e.status === 402)
      return "Your current plan capacity has been reached. Review usage and upgrade options in workspace billing.";
    if (e.status === 401)
      return "Your session expired. Sign in again to continue.";
    if ([403, 404].includes(e.status))
      return "You need editing access to this workspace.";
    if (e.status === 410)
      return "This setup has expired. Start a new setup from Workspaces.";
    if ([409, 412].includes(e.status))
      return "A newer version exists. Reload the saved version before editing.";
    if (e.status === 400) return "Check the details and try again.";
    if (e.status === 429)
      return "Too many changes in a short time. Wait a minute, then reload the saved setup.";
    if (e.status === 503)
      return "The workspace service is temporarily unavailable. Your saved setup will be available when the service recovers.";
  }
  return "Couldn’t access setup. Check your connection or browser storage and try again.";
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
  if (!res.ok) throw new Failure(res.status);
  return res.json();
}
export type RecordState = {
  setup: Setup;
  revision: number;
  id: string;
  order?: string[];
};
export function local() {
  const raw = localStorage.getItem(setupKey);
  if (!raw) return;
  const record = JSON.parse(raw);
  if (!isId(record.id) || !Number.isSafeInteger(record.revision)) throw Error();
  return {
    id: String(record.id),
    revision: Number(record.revision),
    setup: readSetup(record.setup),
  };
}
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
  if (workspace === null) {
    const existing = local();
    const data = readWorkspace();
    if (existing && !data.tools.some((t) => t.id === existing.id))
      return existing;
    const previous = data.tools.find((t) => t.setup)?.setup;
    const setup = {
      ...empty,
      timezone: zones.includes(Intl.DateTimeFormat().resolvedOptions().timeZone)
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : "UTC",
    };
    if (previous) {
      const { business, industry, country, timezone, currency, brand, color } =
        readSetup(previous);
      Object.assign(setup, {
        business,
        industry,
        country,
        timezone,
        currency,
        brand,
        color,
      });
    } else if (data.business !== initial.business || data.tools.length)
      setup.business = data.business;
    return { setup, revision: 0, id: crypto.randomUUID() };
  }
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
  if (workspace === null) {
    const write = () => {
      const data = readWorkspace();
      const old = local();
      if (
        data.tools.some((t) => t.id === prev.id) ||
        (old && !data.tools.some((t) => t.id === old.id)
          ? old.id !== prev.id || old.revision !== prev.revision
          : prev.revision !== 0)
      )
        throw new Failure(409);
      const next = { ...prev, setup: s, revision: prev.revision + 1 };
      if (finish) {
        const tool = {
          ...draft(s),
          id: prev.id,
          savedAt: new Date().toISOString(),
          views: 0,
          leads: 0,
          live: false,
          setup: s,
        };
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            ...data,
            samples: false,
            business: tool.business,
            industry: tool.industry,
            tools: [tool, ...data.tools],
            draft: data.started
              ? data.draft
              : {
                  ...initial,
                  business: tool.business,
                  industry: tool.industry,
                },
          }),
        );
        localStorage.removeItem(setupKey);
      } else localStorage.setItem(setupKey, JSON.stringify(next));
      return next;
    };
    return navigator.locks ? navigator.locks.request(setupKey, write) : write();
  }
  const path = "/" + workspace + "/discovery-sessions";
  const answers: Record<string, unknown> = {
    studio: s,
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
