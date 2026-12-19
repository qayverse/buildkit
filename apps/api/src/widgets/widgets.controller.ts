import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Put,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import {
  CreateWidgetSchema,
  DuplicateWidgetSchema,
  ListWidgetsQuerySchema,
  type PageDto,
  RenameWidgetSchema,
  type SampleSimulationDto,
  SimulateWidgetSchema,
  type TemplateSummaryDto,
  UuidSchema,
  type ValidateRulesResponseDto,
  type WidgetDetailDto,
  type WidgetDraftDto,
  type WidgetVersionDto,
} from "../common/contracts";
import {
  getUniversalWidgetJsonSchema,
  UniversalWidgetConfigSchema,
} from "./universal-widget.schema";
import { parseWithZod } from "../common/zod-validation";
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from "../tenancy/tenant-context";
import { WidgetsService } from "./widgets.service";

@Controller("workspaces/:workspaceId")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class WidgetsController {
  constructor(
    @Inject(WidgetsService)
    private readonly widgetsService: WidgetsService,
  ) {}

  @Get("widgets")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async listWidgets(
    @CurrentTenant() tenant: TenantContext,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<PageDto<WidgetDraftDto>> {
    const query = parseWithZod(ListWidgetsQuerySchema, rawQuery);
    return this.widgetsService.listWidgets(tenant, query);
  }

  @Post("widgets")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store")
  async createWidget(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    const body = parseWithZod(CreateWidgetSchema, rawBody);
    const created = await this.widgetsService.createWidget(tenant, body);
    res.setHeader("ETag", `"${created.revision}"`);
    return created;
  }

  @Get("widgets/:widgetId")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async getWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const widget = await this.widgetsService.getWidget(tenant, widgetId);
    res.setHeader("ETag", `"${widget.revision}"`);
    return widget;
  }

  @Post("widgets/:widgetId/duplicate")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store")
  async duplicateWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Body() rawBody: unknown,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(DuplicateWidgetSchema, rawBody ?? {});
    return this.widgetsService.duplicateWidget(tenant, widgetId, body);
  }

  @Patch("widgets/:widgetId/rename")
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async renameWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Body() rawBody: unknown,
    @Headers("if-match") ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(RenameWidgetSchema, rawBody);
    const updated = await this.widgetsService.renameWidget(
      tenant,
      widgetId,
      body,
      ifMatch,
    );
    res.setHeader("ETag", `"${updated.revision}"`);
    return updated;
  }

  @Post("widgets/:widgetId/archive")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async archiveWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Headers("if-match") ifMatch?: string,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    return this.widgetsService.archiveWidget(tenant, widgetId, ifMatch);
  }

  @Post("widgets/:widgetId/restore")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async restoreWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Headers("if-match") ifMatch?: string,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    return this.widgetsService.restoreWidget(tenant, widgetId, ifMatch);
  }

  @Delete("widgets/:widgetId")
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async deleteWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Headers("if-match") ifMatch?: string,
  ): Promise<{ deleted: true; id: string }> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    return this.widgetsService.softDeleteWidget(tenant, widgetId, ifMatch);
  }

  @Get("templates/favorites")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async listFavoriteTemplates(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<{ items: TemplateSummaryDto[] }> {
    const items = await this.widgetsService.listFavoriteTemplates(tenant);
    return { items };
  }

  @Post("templates/:templateId/favorite")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async addFavoriteTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param("templateId") templateId: string,
  ): Promise<{ templateId: string; favorited: true }> {
    return this.widgetsService.addFavoriteTemplate(tenant, templateId);
  }

  @Delete("templates/:templateId/favorite")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async removeFavoriteTemplate(
    @CurrentTenant() tenant: TenantContext,
    @Param("templateId") templateId: string,
  ): Promise<{ templateId: string; favorited: false }> {
    return this.widgetsService.removeFavoriteTemplate(tenant, templateId);
  }

  @Put("widgets/:widgetId/draft")
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  replaceDraft(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") widgetId: string,
    @Body() body: unknown,
    @Headers("if-match") revision: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    return this.saveDraft(tenant, widgetId, body, revision, res);
  }

  @Patch("widgets/:widgetId/draft")
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async saveDraft(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Body() rawBody: unknown,
    @Headers("if-match") ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const config = parseWithZod(UniversalWidgetConfigSchema, rawBody);
    const updated = await this.widgetsService.saveDraft(
      tenant,
      widgetId,
      config,
      ifMatch,
    );
    res.setHeader("ETag", `"${updated.revision}"`);
    return updated;
  }

  @Post("widgets/:widgetId/checkpoints")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store")
  async createCheckpoint(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
  ): Promise<WidgetVersionDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    return this.widgetsService.createCheckpoint(tenant, widgetId);
  }

  @Post("widgets/:widgetId/checkpoints/:versionNumber/restore")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async restoreCheckpoint(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Param("versionNumber") rawVersionNumber: string,
    @Headers("if-match") ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WidgetDetailDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const versionNumber = Number(rawVersionNumber);
    const updated = await this.widgetsService.restoreCheckpoint(
      tenant,
      widgetId,
      Number.isInteger(versionNumber) ? versionNumber : -1,
      ifMatch,
    );
    res.setHeader("ETag", `"${updated.revision}"`);
    return updated;
  }

  @Post("widgets/:widgetId/simulate")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async simulateWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Body() rawBody: unknown,
  ): Promise<SampleSimulationDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(SimulateWidgetSchema, rawBody ?? {});
    return this.widgetsService.simulateWidget(tenant, widgetId, body);
  }

  @Post("widgets/:widgetId/validate-rules")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async validateRules(
    @CurrentTenant() tenant: TenantContext,
    @Param("widgetId") rawWidgetId: string,
    @Body() rawBody: unknown,
  ): Promise<ValidateRulesResponseDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const configOverride =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : undefined;
    return this.widgetsService.validateWidgetRules(
      tenant,
      widgetId,
      configOverride,
    );
  }
}

@Controller("schemas")
@UseGuards(AuthGuard)
export class SchemasController {
  @Get("universal-widget")
  @Header("Cache-Control", "no-store")
  getUniversalWidgetSchema(): Record<string, unknown> {
    return getUniversalWidgetJsonSchema();
  }
}
