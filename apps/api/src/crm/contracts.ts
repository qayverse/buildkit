import { z } from "zod";
export const LeadStatus = z.enum([
  "new",
  "qualified",
  "contacted",
  "won",
  "archived",
]);
export const LeadQuery = z
  .object({
    q: z.string().trim().max(120).optional(),
    status: LeadStatus.optional(),
    widgetId: z.uuid().optional(),
    cursor: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    followUp: z.enum(["all", "overdue", "scheduled"]).default("all"),
  })
  .strict();
export const LeadPatch = z
  .object({
    status: LeadStatus.optional(),
    followUpAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Choose a change");
export const NoteInput = z
  .object({ body: z.string().trim().min(1).max(4000) })
  .strict();
export const AnalyticsQuery = z
  .object({
    days: z.coerce.number().int().min(1).max(90).default(30),
    widgetId: z.uuid().optional(),
  })
  .strict();
export const EventInput = z
  .object({
    eventId: z.uuid(),
    sessionId: z.uuid(),
    eventType: z.enum(["view", "start"]),
    versionChecksum: z.string().regex(/^[a-f0-9]{64}$/),
    source: z.enum(["direct", "link", "embed", "qr"]).default("direct"),
    device: z
      .enum(["desktop", "mobile", "tablet", "unknown"])
      .default("unknown"),
    consent: z.literal(true),
    geo: z.string().max(100).optional(),
  })
  .strict();
export function csvCell(value: unknown) {
  let text = String(value ?? "");
  let index = 0;
  while (
    index < text.length &&
    (text.charCodeAt(index) <= 32 ||
      text.charCodeAt(index) === 127 ||
      /\s/.test(text.charAt(index)))
  )
    index++;
  const first = text[index];
  if (first && "=+@-".includes(first)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
