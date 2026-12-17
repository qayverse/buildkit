import { Controller, Get, Header, Inject, UseGuards } from '@nestjs/common';
import type { AuthSessionDto } from '../common/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from './auth.guard';
import type { AuthenticatedPrincipal } from './auth.types';
import { CurrentPrincipal } from './current-principal.decorator';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  @Get('session')
  @UseGuards(AuthGuard)
  @Header('Cache-Control', 'no-store')
  async getSession(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ): Promise<AuthSessionDto> {
    const [userRecord, memberships] = await Promise.all([
      this.prisma.user.upsert({
        where: { id: principal.userId },
        create: { id: principal.userId },
        update: {},
        select: { displayName: true },
      }),
      this.prisma.membership.findMany({
        where: {
          userId: principal.userId,
          status: 'active',
          workspace: {
            status: { not: 'deleting' },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          workspaceId: true,
          role: true,
          status: true,
          workspace: {
            select: {
              name: true,
              slug: true,
              status: true,
            },
          },
        },
      }),
    ]);

    return {
      user: {
        id: principal.userId,
        email: principal.email,
        displayName: userRecord?.displayName ?? null,
      },
      memberships: memberships.map((m) => ({
        id: m.id,
        workspaceId: m.workspaceId,
        workspaceName: m.workspace.name,
        workspaceSlug: m.workspace.slug,
        workspaceStatus: m.workspace.status,
        role: m.role,
        status: m.status,
      })),
      expiresAt: principal.expiresAt,
    };
  }
}
