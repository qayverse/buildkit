import { z } from "zod";
export const InviteInput = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    role: z.enum(["admin", "editor", "analyst"]).default("editor"),
  })
  .strict();
export const MemberInput = z
  .object({ role: z.enum(["owner", "admin", "editor", "analyst"]) })
  .strict();
export const TokenInput = z
  .object({ token: z.string().regex(/^[a-f0-9]{64}$/) })
  .strict();
export const UserPreferences = z
  .object({
    language: z.enum(["en", "ur", "es", "nl", "ar"]).default("en"),
    appearance: z.enum(["light", "dark"]).default("light"),
  })
  .strict();
export const PersonalInput = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    preferences: UserPreferences,
  })
  .strict();
export const HookEvents = z.enum([
  "lead.captured",
  "widget.published",
  "widget.unpublished",
  "profile.updated",
  "team.member_changed",
  "team.invitation_accepted",
]);
export const HookInput = z
  .object({
    url: z.url().max(1000),
    events: z.array(HookEvents).min(1).max(6),
    enabled: z.boolean().default(true),
  })
  .strict();
export const DeletionInput = z
  .object({ scope: z.enum(["workspace", "account"]) })
  .strict();
export const ConfirmDeletion = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    confirmation: z.string().trim().min(1).max(160),
  })
  .strict();
