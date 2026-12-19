import {
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentPrincipal } from "../auth/current-principal.decorator";
import type { AuthenticatedPrincipal } from "../auth/auth.types";
import {
  CurrentTenant,
  RequireRoles,
  WorkspaceAuthGuard,
  type TenantContext,
} from "../tenancy/tenant-context";
import { PrismaService } from "../prisma/prisma.service";
import { parseWithZod } from "../common/zod-validation";
import { UuidSchema } from "../common/contracts";
import {
  WorkspacesService,
  parseIfMatchRevision,
} from "../workspaces/workspaces.service";
import { BusinessProfileService } from "./profile.service";
import { TeamService } from "./team.service";
import { WebhookService } from "./webhook.service";
import { BindingInput } from "./facts";
import {
  InviteInput,
  MemberInput,
  TokenInput,
  PersonalInput,
  UserPreferences,
  HookInput,
} from "./contracts";
@Controller("workspaces/:workspaceId")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class BusinessController {
  constructor(
    @Inject(BusinessProfileService)
    private readonly profiles: BusinessProfileService,
    @Inject(TeamService) private readonly team: TeamService,
    @Inject(WebhookService) private readonly hooks: WebhookService,
    @Inject(WorkspacesService) private readonly workspaces: WorkspacesService,
  ) {}
  @Get("settings")
  @RequireRoles("owner", "admin", "editor", "analyst")
  async bootstrap(@CurrentTenant() tenant: TenantContext) {
    return {
      workspace: await this.workspaces.getWorkspace(tenant),
      profile: await this.workspaces.getBusinessProfile(tenant),
      role: tenant.role,
      userId: tenant.userId,
      permissions: {
        editBusiness: tenant.role !== "analyst",
        manageTeam: ["owner", "admin"].includes(tenant.role),
        manageIntegrations: ["owner", "admin"].includes(tenant.role),
        exportData: tenant.role === "owner",
        deleteWorkspace: tenant.role === "owner",
      },
    };
  }
  @Get("profile/history") @RequireRoles("owner", "admin", "editor") history(
    @CurrentTenant() tenant: TenantContext,
    @Query("cursor") cursor?: string,
  ) {
    return this.profiles.history(
      tenant,
      cursor
        ? parseWithZod(z.coerce.number().int().positive(), cursor)
        : undefined,
    );
  }
  @Get("profile/impacts") @RequireRoles("owner", "admin", "editor") impacts(
    @CurrentTenant() tenant: TenantContext,
    @Query("cursor") cursor?: string,
  ) {
    return this.profiles.impacts(
      tenant,
      cursor ? parseWithZod(UuidSchema, cursor) : undefined,
    );
  }
  @Post("profile/impacts/:widgetId/apply")
  @HttpCode(200)
  @RequireRoles("owner", "admin", "editor")
  apply(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") id: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
  ) {
    const input = parseWithZod(
      z.object({ profileRevision: z.number().int().positive() }).strict(),
      body,
    );
    return this.profiles.apply(
      tenant,
      parseWithZod(UuidSchema, id),
      input.profileRevision,
      revision,
    );
  }
  @Get("widgets/:widgetId/profile-bindings")
  @RequireRoles("owner", "admin", "editor")
  bindings(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") id: string,
  ) {
    return this.profiles.bindings(tenant, parseWithZod(UuidSchema, id));
  }
  @Put("widgets/:widgetId/profile-bindings")
  @RequireRoles("owner", "admin", "editor")
  saveBindings(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") id: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.profiles.saveBindings(
      tenant,
      parseWithZod(UuidSchema, id),
      parseWithZod(BindingInput, body),
      revision,
    );
  }
  @Get("members") @RequireRoles("owner", "admin") members(
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.team.members(tenant);
  }
  @Patch("members/:memberId") @RequireRoles("owner", "admin") member(
    @CurrentTenant() tenant: TenantContext,
    @Param("memberId") id: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.team.member(
      tenant,
      parseWithZod(UuidSchema, id),
      parseWithZod(MemberInput, body),
      revision,
    );
  }
  @Delete("members/:memberId") @RequireRoles("owner", "admin") removeMember(
    @CurrentTenant() tenant: TenantContext,
    @Param("memberId") id: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.team.member(
      tenant,
      parseWithZod(UuidSchema, id),
      null,
      revision,
    );
  }
  @Post("invitations") @RequireRoles("owner", "admin") invite(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: unknown,
  ) {
    return this.team.invite(tenant, parseWithZod(InviteInput, body));
  }
  @Delete("invitations/:inviteId") @RequireRoles("owner", "admin") revoke(
    @CurrentTenant() tenant: TenantContext,
    @Param("inviteId") id: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.team.revoke(tenant, parseWithZod(UuidSchema, id), revision);
  }
  @Post("invitations/:inviteId/resend")
  @HttpCode(200)
  @RequireRoles("owner", "admin")
  resend(
    @CurrentTenant() tenant: TenantContext,
    @Param("inviteId") id: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.team.resend(tenant, parseWithZod(UuidSchema, id), revision);
  }
  @Get("webhooks") @RequireRoles("owner", "admin") webhooks(
    @CurrentTenant() tenant: TenantContext,
  ) {
    return this.hooks.list(tenant);
  }
  @Post("webhooks") @RequireRoles("owner", "admin") createHook(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: unknown,
  ) {
    return this.hooks.save(tenant, parseWithZod(HookInput, body));
  }
  @Patch("webhooks/:hookId") @RequireRoles("owner", "admin") updateHook(
    @CurrentTenant() tenant: TenantContext,
    @Param("hookId") id: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.hooks.save(
      tenant,
      parseWithZod(HookInput, body),
      parseWithZod(UuidSchema, id),
      revision,
    );
  }
  @Delete("webhooks/:hookId") @RequireRoles("owner", "admin") removeHook(
    @CurrentTenant() tenant: TenantContext,
    @Param("hookId") id: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.hooks.remove(tenant, parseWithZod(UuidSchema, id), revision);
  }
  @Post("webhooks/:hookId/rotate")
  @HttpCode(200)
  @RequireRoles("owner", "admin")
  rotateHook(
    @CurrentTenant() tenant: TenantContext,
    @Param("hookId") id: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.hooks.rotate(tenant, parseWithZod(UuidSchema, id), revision);
  }
  @Post("webhooks/:hookId/test")
  @HttpCode(200)
  @RequireRoles("owner", "admin")
  testHook(
    @CurrentTenant() tenant: TenantContext,
    @Param("hookId") id: string,
  ) {
    return this.hooks.test(tenant, parseWithZod(UuidSchema, id));
  }
  @Get("webhooks/:hookId/deliveries")
  @RequireRoles("owner", "admin")
  hookDeliveries(
    @CurrentTenant() tenant: TenantContext,
    @Param("hookId") id: string,
  ) {
    return this.hooks.deliveries(tenant, parseWithZod(UuidSchema, id));
  }
}
@Controller("invitations")
export class InvitationsController {
  constructor(@Inject(TeamService) private readonly team: TeamService) {}
  @Get("preview") @Header("Cache-Control", "no-store") preview(
    @Query("token") token: string,
  ) {
    return this.team.preview(parseWithZod(TokenInput, { token }).token);
  }
  @Post("accept") @HttpCode(200) @UseGuards(AuthGuard) accept(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: unknown,
  ) {
    return this.team.accept(principal, parseWithZod(TokenInput, body).token);
  }
}
@Controller("account")
@UseGuards(AuthGuard)
export class PersonalSettingsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  @Get() async get(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: principal.userId },
    });
    return {
      id: user.id,
      email: principal.email,
      displayName: user.displayName ?? "",
      revision: user.revision,
      preferences: UserPreferences.parse(user.preferences ?? {}),
    };
  }
  @Patch() async update(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
  ) {
    const input = parseWithZod(PersonalInput, body);
    const updated = await this.prisma.user.updateMany({
      where: {
        id: principal.userId,
        revision: parseIfMatchRevision(revision),
        disabledAt: null,
      },
      data: {
        displayName: input.displayName,
        preferences: input.preferences,
        revision: { increment: 1 },
      },
    });
    if (!updated.count) {
      throw new ConflictException(
        "Personal settings changed. Reload before saving.",
      );
    }
    return this.get(principal);
  }
}
