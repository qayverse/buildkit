import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

export async function demoMode(tx: Prisma.TransactionClient) {
  const [row] = await tx.$queryRaw<{ active: boolean }[]>
    `SELECT buildkit_private.demo_mode() AS active`;
  if (!row) throw new Error("Demo status unavailable");
  return row.active;
}

export async function requirePayments(tx: Prisma.TransactionClient) {
  if (await demoMode(tx))
    throw new ConflictException("Payments are disabled during the free demo.");
}
