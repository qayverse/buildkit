// Restrict post-auth destinations to existing private Studio routes.
const routes = [
  "/overview",
  "/viewplans",
  "/billings",
  "/workspaces",
  "/onboarding",
  "/publishing",
  "/billing",
  "/admin",
  "/account",
  "/join",
  "/analytics",
  "/builder",
  "/create",
  "/leads",
  "/library",
  "/resources",
  "/rules",
  "/settings",
  "/tools",
];
export function privatePath(path: string) {
  return (
    path === "/" ||
    routes.some((route) => path === route || path.startsWith(route + "/"))
  );
}
// A fresh account has no workspace memberships yet, so a workspace-scoped
// returnTo (for example from a shared or stale link) can only dead-end on a
// workspace the account cannot open. Land on the chooser instead; invitation
// acceptance is the one flow a new account may legitimately continue, and it
// still grants nothing until the invitation is explicitly accepted.
export function signupDestination(value?: string | null) {
  const destination = returnDestination(value);
  return destination === "/join" || destination.startsWith("/join?")
    ? destination
    : "/workspaces";
}
export function returnDestination(value?: string | null) {
  if (
    !value ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u0020\u007f]/.test(value)
  )
    return "/workspaces";
  try {
    const url = new URL(value, "https://studio.invalid");
    return url.origin === "https://studio.invalid" && privatePath(url.pathname)
      ? url.pathname + url.search
      : "/workspaces";
  } catch {
    return "/workspaces";
  }
}
