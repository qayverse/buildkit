import { BadRequestException } from "@nestjs/common";
import { encryptSecret, decryptSecret } from "./secrets";
const prefix = "slack:v1:";
export const maskedSlack = "https://hooks.slack.com/services/hidden";
export function isSlack(value: string) {
  if (value.startsWith(prefix)) return true;
  try {
    return new URL(value).hostname === "hooks.slack.com";
  } catch {
    return false;
  }
}
export function protectWebhook(raw: string) {
  if (!isSlack(raw)) return raw;
  const url = new URL(raw);
  if (
    !/^\/services\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(
      url.pathname,
    ) ||
    url.search ||
    url.protocol !== "https:"
  ) {
    throw new BadRequestException(
      "Enter the complete Slack incoming webhook URL.",
    );
  }
  return prefix + encryptSecret(raw, "slack-webhook");
}
export function deliveryUrl(stored: string) {
  return stored.startsWith(prefix)
    ? decryptSecret(stored.slice(prefix.length), "slack-webhook")
    : stored;
}
const messages: Record<string, string> = {
  "webhook.test": "Your Slack webhook is connected.",
  "lead.captured": "New quote request received. Open Leads to follow up.",
  "widget.published": "A tool was published.",
  "widget.unpublished": "A tool was unpublished.",
  "profile.updated": "The business profile was updated.",
  "team.member_changed": "Workspace membership changed.",
  "team.invitation_accepted": "A workspace invitation was accepted.",
};
export function slackPayload(event: unknown) {
  const message =
    typeof event === "string" && Object.hasOwn(messages, event)
      ? messages[event]
      : "New workspace activity.";
  return { text: "BuildKit · " + message };
}
