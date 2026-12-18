export const leadsKey = "buildkit.customer.requests.v1";
export const eventsKey = "buildkit.customer.events.v1";
export type Lead = {
  id: string;
  toolId: string;
  name: string;
  email: string;
  result: string;
  at: string;
  status?: "new" | "qualified" | "contacted" | "closed";
  notes?: string;
  followUp?: string;
  source?: string;
  device?: string;
  consent?: boolean;
};
export type Event = {
  id: string;
  session: string;
  toolId: string;
  action: "view" | "start" | "calculate" | "submit";
  at: string;
  source: string;
  device: string;
};
export function readLeads(): Lead[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(leadsKey) ?? "[]");
    return Array.isArray(value)
      ? value.filter(
          (item): item is Lead =>
            !!item &&
            typeof item.id === "string" &&
            typeof item.toolId === "string" &&
            typeof item.name === "string" &&
            typeof item.email === "string" &&
            typeof item.at === "string",
        )
      : [];
  } catch {
    return [];
  }
}
export function readEvents(): Event[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(eventsKey) ?? "[]");
    return Array.isArray(value)
      ? value.filter(
          (item): item is Event =>
            !!item &&
            typeof item.session === "string" &&
            typeof item.toolId === "string" &&
            ["view", "start", "calculate", "submit"].includes(item.action),
        )
      : [];
  } catch {
    return [];
  }
}
export function recordEvent(event: Event) {
  try {
    const current = readEvents();
    if (current.some((item) => item.id === event.id)) return;
    localStorage.setItem(
      eventsKey,
      JSON.stringify([...current.slice(-999), event]),
    );
  } catch {
    /* Browser storage can be unavailable. */
  }
}
export function csv(leads: Lead[]) {
  const safe = (value: string) => {
    const neutral = /^[\s]*[=+@\-\t\r]/.test(value) ? "'" + value : value;
    return '"' + neutral.replaceAll('"', '""') + '"';
  };
  return [
    "Name,Email,Tool,Result,Status,Created,Consent",
    ...leads.map((lead) =>
      [
        lead.name,
        lead.email,
        lead.toolId,
        lead.result,
        lead.status ?? "new",
        lead.at,
        lead.consent ? "yes" : "no",
      ]
        .map(safe)
        .join(","),
    ),
  ].join("\r\n");
}
