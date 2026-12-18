import { BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
export async function unavailableTemplates(
  prisma: PrismaService,
): Promise<Set<string>> {
  const rows = await prisma.systemTemplatePublication.findMany({
    where: { enabled: false },
    select: { id: true },
    take: 100,
  });
  return new Set(rows.map((row) => row.id));
}
export async function assertTemplateAvailable(
  prisma: PrismaService,
  id: string,
) {
  if ((await unavailableTemplates(prisma)).has(id))
    throw new BadRequestException({
      code: "TEMPLATE_RETIRED",
      message:
        "This template is no longer available for new tools. Existing tools are preserved.",
    });
}
