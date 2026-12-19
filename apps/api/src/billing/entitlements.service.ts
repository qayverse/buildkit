import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { Limits, Tier, monthlyWindow } from "./contracts";
export function effectivePlan(
  subscription: {
    planId: string;
    providerVersion: number | bigint;
    status: string;
    currentPeriodEnd: Date | null;
    graceEndsAt: Date | null;
  } | null,
  now = new Date(),
) {
  if (
    !subscription ||
    subscription.providerVersion <= 0 ||
    !subscription.currentPeriodEnd ||
    subscription.currentPeriodEnd <= now
  )
    return "free";
  if (
    subscription.status === "active" ||
    (subscription.status === "past_due" &&
      subscription.graceEndsAt &&
      subscription.graceEndsAt > now)
  )
    return subscription.planId;
  return "free";
}
@Injectable()
export class EntitlementsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async read(workspaceId: string) {
    const rows = await this.prisma.$transaction((tx) =>
      tx.$queryRaw<{ planId: string; limits: unknown; fixture: boolean }[]>(
        Prisma.sql`SELECT * FROM buildkit_private.entitlements(${workspaceId}::uuid)`,
      ),
    );
    const record = rows[0];
    if (!record || (record.fixture && process.env.NODE_ENV === "production"))
      throw new ServiceUnavailableException(
        "Approved billing plan configuration is required",
      );
    const planId = Tier.parse(record.planId);
    const limits = Limits.parse(record.limits);
    return {
      planId,
      limits: {
        ...limits,
        brandingRemoval:
          limits.brandingRemoval &&
          ["business", "agency", "white_label"].includes(planId),
      },
      ...monthlyWindow(),
    };
  }
}
