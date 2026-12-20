import { demoMode } from "./demo";
import type { Prisma } from "@prisma/client";
import { Tier } from "./contracts";

export const workspaceLimits = {
  free: 1,
  creator: 3,
  business: 10,
  agency: 25,
  white_label: 50,
} satisfies Record<ReturnType<typeof Tier.parse>, number>;

// Only owned, active workspaces confer account capacity. Paid plans do not stack.
export async function workspaceQuota(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  if (await demoMode(tx)) return null;
  const groups = await tx.$queryRaw<
    { planId: string | null; count: number; workspaceId: string }[]
  >`
 SELECT e."planId",count(*)::int AS count,min(w.id::text) AS "workspaceId"
 FROM public.memberships m JOIN public.workspaces w ON w.id=m.workspace_id
 LEFT JOIN LATERAL buildkit_private.entitlements(w.id) e ON true
 WHERE m.user_id=${userId}::uuid AND m.status='active' AND m.role='owner' AND w.status='active'
 GROUP BY e."planId"`;
  let used = 0;
  let tier: keyof typeof workspaceLimits = "free";
  let billingWorkspace: string | undefined;
  for (const group of groups) {
    used += group.count;
    const plan = Tier.parse(group.planId ?? "free");
    if (!billingWorkspace || workspaceLimits[plan] > workspaceLimits[tier]) {
      tier = plan;
      billingWorkspace = group.workspaceId;
    }
  }
  return { used, limit: workspaceLimits[tier], tier, billingWorkspace };
}
