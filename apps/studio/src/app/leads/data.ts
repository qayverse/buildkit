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
