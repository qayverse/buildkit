import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import {
  CurrentTenant,
  RequireRoles,
  WorkspaceAuthGuard,
  type TenantContext,
} from "../tenancy/tenant-context";
import { UuidSchema } from "../common/contracts";
import { parseWithZod } from "../common/zod-validation";
import {
  LeadQuery,
  LeadPatch,
  NoteInput,
  AnalyticsQuery,
  EventInput,
} from "./contracts";
import { CrmService } from "./crm.service";
@Controller("workspaces/:workspaceId")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class CrmController {
  constructor(@Inject(CrmService) private readonly crm: CrmService) {}
  @Get("leads") @RequireRoles("owner", "admin", "editor") list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: Record<string, unknown>,
  ) {
    return this.crm.list(tenant, parseWithZod(LeadQuery, query));
  }
  @Get("leads/export") @RequireRoles("owner", "admin") async export(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: Record<string, unknown>,
    @Res() response: Response,
  ) {
    const csv = await this.crm.export(tenant, parseWithZod(LeadQuery, query));
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader(
      "Content-Disposition",
      'attachment; filename="buildkit-leads.csv"',
    );
    response.send(csv);
  }
  @Get("leads/:leadId") @RequireRoles("owner", "admin", "editor") async detail(
    @CurrentTenant() tenant: TenantContext,
    @Param("leadId") raw: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const value = await this.crm.detail(tenant, parseWithZod(UuidSchema, raw));
    response.setHeader("ETag", '"' + value.revision + '"');
    return value;
  }
  @Patch("leads/:leadId")
  @RequireRoles("owner", "admin", "editor")
  async update(
    @CurrentTenant() tenant: TenantContext,
    @Param("leadId") raw: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const value = await this.crm.update(
      tenant,
      parseWithZod(UuidSchema, raw),
      parseWithZod(LeadPatch, body),
      revision,
    );
    response.setHeader("ETag", '"' + value.revision + '"');
    return value;
  }
  @Post("leads/:leadId/notes") @RequireRoles("owner", "admin", "editor") note(
    @CurrentTenant() tenant: TenantContext,
    @Param("leadId") raw: string,
    @Body() body: unknown,
  ) {
    return this.crm.addNote(
      tenant,
      parseWithZod(UuidSchema, raw),
      parseWithZod(NoteInput, body).body,
    );
  }
  @Delete("leads/:leadId/personal-data")
  @RequireRoles("owner", "admin")
  anonymize(
    @CurrentTenant() tenant: TenantContext,
    @Param("leadId") raw: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.crm.anonymize(tenant, parseWithZod(UuidSchema, raw), revision);
  }
  @Get("analytics/tools")
  @RequireRoles("owner", "admin", "editor", "analyst")
  tools(
    @CurrentTenant() tenant: TenantContext,
    @Query("cursor") cursor?: string,
  ) {
    return this.crm.tools(
      tenant,
      cursor ? parseWithZod(UuidSchema, cursor) : undefined,
    );
  }
  @Get("analytics")
  @RequireRoles("owner", "admin", "editor", "analyst")
  analytics(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: Record<string, unknown>,
  ) {
    return this.crm.analytics(tenant, parseWithZod(AnalyticsQuery, query));
  }
}
@Controller("public/widgets")
export class PublicAnalyticsController {
  constructor(@Inject(CrmService) private readonly crm: CrmService) {}
  @Post(":slug/events")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  ingest(@Param("slug") slug: string, @Body() body: unknown) {
    return this.crm.ingest(slug, parseWithZod(EventInput, body));
  }
}
