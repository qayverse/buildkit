import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentPrincipal } from "../auth/current-principal.decorator";
import type { AuthenticatedPrincipal } from "../auth/auth.types";
import {
  CurrentTenant,
  RequireRoles,
  WorkspaceAuthGuard,
  type TenantContext,
} from "../tenancy/tenant-context";
import { parseWithZod } from "../common/zod-validation";
import { UuidSchema } from "../common/contracts";
import { DataService } from "./data.service";
@Controller("workspaces/:workspaceId/data")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
@RequireRoles("owner")
export class WorkspaceDataController {
  constructor(@Inject(DataService) private readonly data: DataService) {}
  @Get("export") export(
    @CurrentTenant() tenant: TenantContext,
    @Res() res: Response,
  ) {
    return this.data.export(tenant, res);
  }
  @Post("deletion") request(@CurrentTenant() tenant: TenantContext) {
    return this.data.request(tenant.userId, tenant.workspaceId);
  }
}
@Controller("account/deletions")
@UseGuards(AuthGuard)
export class AccountDataController {
  constructor(@Inject(DataService) private readonly data: DataService) {}
  @Post() request(@CurrentPrincipal() p: AuthenticatedPrincipal) {
    return this.data.request(p.userId);
  }
  @Get(":id") status(
    @CurrentPrincipal() p: AuthenticatedPrincipal,
    @Param("id") id: string,
  ) {
    return this.data.status(p.userId, parseWithZod(UuidSchema, id));
  }
  @Post(":id/confirm") @HttpCode(200) confirm(
    @CurrentPrincipal() p: AuthenticatedPrincipal,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parseWithZod(
      z
        .object({
          token: z.string().regex(/^[a-f0-9]{64}$/),
          confirmation: z.string().min(1).max(160),
        })
        .strict(),
      body,
    );
    return this.data.confirm(
      p.userId,
      parseWithZod(UuidSchema, id),
      input.token,
      input.confirmation,
    );
  }
}
