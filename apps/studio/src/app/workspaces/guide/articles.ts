import type { Access } from "../access";

export type Article = {
  slug: string;
  title: string;
  goal: string;
  result: string;
  role: string;
  permission?: "editTools" | "publishTools" | "manageBilling";
  route: string;
  action: string;
  tool?: boolean;
  steps: string[];
  help: string;
  alt: string;
};
export const articles: Article[] = [
  {
    slug: "choose-workspace",
    title: "Choose a workspace",
    goal: "Keep each business and its tools in the right place.",
    result: "You see the correct business name in the sidebar.",
    role: "Any member",
    route: "/workspaces",
    action: "Open workspaces",
    alt: "Workspace directory with the active workspace list and owned workspace allowance.",
    steps: [
      "Open the workspace switcher above Overview. Select a business to see its tools and leads.",
      "Check New workspace for your allowance. Only active workspaces you own count. Your highest owned plan sets the limit. Shared memberships do not use a slot.",
      "To switch accounts, open Your account, sign out and sign in with the email that received the invitation.",
    ],
    help: "Missing a workspace? Check the invited email and ask an owner to resend the invitation. Avoid creating a second copy.",
  },
  {
    slug: "start-tool",
    title: "Start a tool",
    goal: "Choose a template or build your first calculator from scratch.",
    result: "A private draft appears in My tools.",
    role: "Owner, admin or editor",
    permission: "editTools",
    route: "/workspaces/tools",
    action: "Open My tools",
    alt: "My tools with the Open template library button and saved tools.",
    steps: [
      "Choose Create tool on Overview. If prompted, enter your business details and follow the setup questions. A setup session keeps your submitted answers.",
      "In My tools, open the template library. Preview a template for a head start or choose Start from scratch for a blank tool.",
      "Using a template or starting from scratch creates a saved draft. Open it, customize the fields and choose Save changes. Publishing is a separate step.",
    ],
    help: "If you reach the saved tool limit, check Plan & usage. Search My tools before starting another draft.",
  },
  {
    slug: "edit-test",
    title: "Edit and test",
    goal: "Test a calculation privately before customers see it.",
    result: "Your tested draft is saved as a version ready for review.",
    role: "Owner, admin or editor",
    permission: "editTools",
    route: "/workspaces/builder",
    action: "Open builder",
    tool: true,
    alt: "Builder showing the Fields tab, question settings and manual save controls.",
    steps: [
      "Use Fields to label each question and set required values or limits. Configure the price and conditions in Rules.",
      "In Appearance, review currency, colors and result text. In Live preview, switch device sizes and test typical values, limits and invalid answers. Simulations do not create leads or usage.",
      "Choose Save changes to keep edits or Discard changes to return to your saved draft. Save version creates a checkpoint. Use Versions to review earlier checkpoints.",
    ],
    help: "If another editor saved first, copy your unsaved values before reloading the latest draft. Reapply your edits and test again.",
  },
  {
    slug: "publish-share",
    title: "Publish and share",
    goal: "Make an approved version available by link or on your website.",
    result: "Customers can open the live tool without signing in.",
    role: "Owner or admin",
    permission: "publishTools",
    route: "/publishing",
    tool: true,
    action: "Open publishing",
    alt: "Live publishing page showing Share and embed, a public link and website options.",
    steps: [
      "Save a version in the builder. Review its inputs, prices and results, then approve it. A private review link expires after 24 hours.",
      "Check published tool capacity. Updating a live tool uses its existing slot. Keep Powered by BuildKit enabled unless your plan allows removal on Business or above.",
      "Publish the approved version. Return through My tools, then Share & embed to copy the public link or QR destination without republishing.",
      "For a website embed, allow the exact HTTPS address including www if used, without a path. Update the live version, then follow the platform steps under Website embed. Test on your published site.",
      "Draft edits stay private until you update the live version. Unpublish tool stops public access and keeps the draft and versions.",
    ],
    help: "If the site blocks scripts, try the iframe or use a link button. If capacity is full, review Plan & usage before taking another tool offline.",
  },
  {
    slug: "follow-up",
    title: "Follow up on leads",
    goal: "Find which tool brought in an inquiry and plan your response.",
    result: "The lead has an outcome and a clear next action.",
    role: "Owner, admin or editor",
    permission: "editTools",
    route: "/workspaces/leads",
    action: "Open leads",
    alt: "Lead inbox with the tool selector, search and follow-up filters.",
    steps: [
      "In Leads, open Inbox. Check Source tool or select one tool instead of All tools. Narrow the list by status or follow-up date.",
      "Select a customer to review their quote. Add a note, update the status and schedule the next follow-up.",
      "Use Notifications to enable new inquiry emails and check delivery history.",
    ],
    help: "Clear filters and check the workspace. A calculation alone does not create a lead. The customer must submit a contact request.",
  },
  {
    slug: "analytics",
    title: "Understand analytics",
    goal: "Compare views, starts, calculations and submitted inquiries.",
    result: "You can explain where customers stop in the estimate flow.",
    role: "Any member",
    route: "/workspaces?view=Analytics",
    action: "Open analytics",
    alt: "Workspace analytics showing period selection, views, leads and conversion rate.",
    steps: [
      "Open Analytics and select a reporting period. Compare it with the previous period. Explore customer analytics for the detailed breakdown.",
      "Views count page opens shared with permission. Starts can come from early interactions with permission or the first calculation attempt. Successful calculations count before contact submission.",
      "Submissions count sent requests. Repeat calculations and optional tracking mean totals may differ. These are events, not unique visitors.",
      "Activity shows workspace changes such as publishing or invitations. Use Analytics for customer behavior.",
    ],
    help: "Unknown country means verified location data was unavailable. Private simulations do not contribute to the live report.",
  },
  {
    slug: "manage-team",
    title: "Manage team access",
    goal: "Invite colleagues and keep shared business details consistent.",
    result: "Each teammate has the access they need.",
    role: "Owner or admin",
    permission: "publishTools",
    route: "/workspaces/settings?tab=team",
    action: "Open team settings",
    alt: "Team settings with invitation email and role controls.",
    steps: [
      "In Settings, open Team. Enter a colleague’s email, choose a role and send the invitation. Use Invitations to resend or revoke pending invites.",
      "Analysts review reports. Editors also build tools and manage leads. Admins can publish and manage integrations. Owners control billing. Keep at least one owner.",
      "In Business, save reusable values such as a rate, then link them to tool fields. Explicit tool overrides take priority over confirmed facts and template defaults.",
      "Review draft impacts before applying a change. Check Profile history for earlier values. Review and publish affected tools separately.",
    ],
    help: "If an invite fails, check seat usage, the recipient address and your own role. Add another owner before changing the last owner.",
  },
  {
    slug: "webhooks",
    title: "Connect Slack or webhooks",
    goal: "Send selected workspace updates to your team.",
    result: "A test delivery reaches your chosen destination.",
    role: "Owner or admin",
    permission: "publishTools",
    route: "/workspaces/settings?tab=integrations",
    action: "Open integrations",
    alt: "Integrations showing the webhook address input and event selection cards.",
    steps: [
      "Create a Slack incoming webhook or prepare a public HTTPS endpoint. Treat its URL like a password.",
      "In Settings, open Integrations. Paste the URL and choose the updates you need, such as New lead received. Connect the webhook.",
      "For a custom receiver, store the signing key securely when first shown. Verify the signature before processing updates. Customer contact details are excluded.",
      "Send a test and check delivery history. Confirm that the message arrived before relying on alerts.",
    ],
    help: "If delivery fails, check that the endpoint is enabled and accepts requests. Delivery gets up to five attempts. Never share keys, customer details or private URLs in screenshots.",
  },
  {
    slug: "plans-settings",
    title: "Plans and settings",
    goal: "Check limits, compare costs and manage your account.",
    result: "You know what your plan covers and when monthly usage resets.",
    role: "Owner for billing",
    permission: "manageBilling",
    route: "/billing",
    action: "Open plan & usage",
    alt: "Plans and billing screen with overview, plans and payment tabs.",
    steps: [
      "Open Plan & usage. Check the reset date for monthly usage. Saved tools, live tools and seats reflect current capacity.",
      "Compare monthly and annual prices under Plans. White-label requires a request. Checkout depends on billing availability.",
      "Use Payment & invoices for available records. Use the sun or moon in the top bar to switch themes. Studio saves the choice to your account. Open Settings for other preferences.",
      "Language switching and workspace export are coming soon. In Data & security, review permanent deletion carefully. Only an owner should confirm deletion after checking the workspace name.",
    ],
    help: "If billing is unavailable, contact the workspace owner. Deleting a workspace is permanent. Switch workspaces instead if you just need another account.",
  },
];
export function canOpen(a: Article, access: Access) {
  return !a.permission || access[a.permission];
}
