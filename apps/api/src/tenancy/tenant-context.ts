import {
  BadRequestException,
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "../auth/auth.guard";
import { type MembershipRole, UuidSchema } from "../common/contracts";
import { PrismaService } from "../prisma/prisma.service";

export interface TenantContext {
  workspaceId: string;
  userId: string;
  membershipId: string;
  role: MembershipRole;
}

export interface TenantRequest extends AuthenticatedRequest {
  tenant?: TenantContext;
}

export const REQUIRED_ROLES_KEY = "required_roles";

export const RequireRoles = (...roles: MembershipRole[]) =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const request = ctx.switchToHttp().getRequest<TenantRequest>();
    if (!request.tenant) {
      throw new ForbiddenException({
        code: "TENANT_CONTEXT_MISSING",
        message: "Workspace tenant context is required",
      });
    }
    return request.tenant;
  },
);

@Injectable()
export class WorkspaceAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector)
    private readonly reflector: Reflector,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<TenantRequest>();
    const principal = request.auth;

    if (!principal) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }

    const rawWorkspaceId = request.params?.workspaceId;
    const parsedWorkspaceId = UuidSchema.safeParse(rawWorkspaceId);
    if (!parsedWorkspaceId.success) {
      throw new BadRequestException({
        code: "INVALID_WORKSPACE_ID",
        message: "Workspace ID must be a valid UUID",
      });
    }

    const workspaceId = parsedWorkspaceId.data;

    const membership = await this.prisma.membership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: principal.userId,
        },
      },
      select: {
        id: true,
        role: true,
        status: true,
      },
    });

    // Foreign or non-existent workspaces must return 404 to prevent tenant enumeration.
    if (!membership || membership.status !== "active") {
      throw new NotFoundException({
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found",
      });
    }

    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, status: true },
    });
    if (!workspace || workspace.status !== "active") {
      throw new NotFoundException({
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found",
      });
    }

    const requiredRoles =
      this.reflector.getAllAndOverride<MembershipRole[] | undefined>(
        REQUIRED_ROLES_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? [];

    if (
      requiredRoles.length > 0 &&
      !requiredRoles.includes(membership.role as MembershipRole)
    ) {
      throw new ForbiddenException({
        code: "INSUFFICIENT_ROLE",
        message: "You do not have permission to perform this action",
      });
    }

    request.tenant = {
      workspaceId,
      userId: principal.userId,
      membershipId: membership.id,
      role: membership.role as MembershipRole,
    };

    return true;
  }
}
