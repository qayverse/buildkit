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
