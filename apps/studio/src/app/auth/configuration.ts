export type AuthConfiguration = {
  studio: string;
  api: string;
  url: string;
  key: string;
};
export type ConfigurationIssue = {
  variable: string;
  reason: "missing" | "invalid_origin" | "invalid_publishable_key";
};
// Normalize harmless env formatting, while rejecting credentials, paths and insecure hosted URLs.
function configuredOrigin(value?: string) {
  const input = value?.trim();
  if (!input || !URL.canParse(input)) return;
  const url = new URL(input);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    return;
  if (
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    return url.origin;
}
export function analyzeConfiguration(
  values: Record<string, string | undefined>,
): { config?: AuthConfiguration; issues: ConfigurationIssue[] } {
  const issues: ConfigurationIssue[] = [];
  function origin(variable: string) {
    const raw = values[variable];
    const value = configuredOrigin(raw);
    if (!value)
      issues.push({
        variable,
        reason: raw?.trim() ? "invalid_origin" : "missing",
      });
    return value;
  }
  const studio = origin("STUDIO_ORIGIN"),
    api = origin("BUILDKIT_API_URL"),
    url = origin("SUPABASE_URL");
  const key = values.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!key?.startsWith("sb_publishable_") || /\s/.test(key))
    issues.push({
      variable: "SUPABASE_PUBLISHABLE_KEY",
      reason: key ? "invalid_publishable_key" : "missing",
    });
  return studio && api && url && key && issues.length === 0
    ? { config: { studio, api, url, key }, issues }
    : { issues };
}
