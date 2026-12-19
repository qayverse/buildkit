import { PrismaService } from "../prisma/prisma.service";
import {
  assertTemplateAvailable,
  unavailableTemplates,
} from "./template-publication";
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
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
  CompleteOnboardingSchema,
  type CompleteOnboardingResponseDto,
  CreateDiscoverySessionSchema,
  type DiscoverySessionDto,
  RecommendTemplatesSchema,
  type TemplateDetailDto,
  TemplateQuerySchema,
  type TemplateRecommendationDto,
  type TemplateSummaryDto,
  UpdateDiscoverySessionSchema,
  UuidSchema,
  SimulateWidgetSchema,
  type SampleSimulationDto,
} from "../common/contracts";
import { parseWithZod } from "../common/zod-validation";
import { evaluateSampleWidget } from "../widgets/universal-widget.schema";
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from "../tenancy/tenant-context";
import { DiscoveryService } from "./discovery.service";
import { findSystemTemplate, listSystemTemplates } from "./template-catalogue";

@Controller()
@UseGuards(AuthGuard)
export class DiscoveryController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(DiscoveryService)
    private readonly discoveryService: DiscoveryService,
  ) {}

  @Get("templates")
  @Header("Cache-Control", "no-store")
  async listTemplates(@Query() rawQuery: Record<string, unknown>): Promise<{
    items: TemplateSummaryDto[];
  }> {
    const query = parseWithZod(TemplateQuerySchema, rawQuery);
    const disabled = await unavailableTemplates(this.prisma);
    return {
      items: listSystemTemplates(query).filter((t) => !disabled.has(t.id)),
    };
  }

  @Get("templates/:templateId")
  @Header("Cache-Control", "no-store")
  async getTemplate(
    @Param("templateId") templateId: string,
  ): Promise<TemplateDetailDto> {
    await assertTemplateAvailable(this.prisma, templateId);
    const template = findSystemTemplate(templateId);
    if (!template) {
      throw new NotFoundException({
        code: "TEMPLATE_NOT_FOUND",
        message: "Template not found",
      });
    }
    return {
      id: template.id,
      version: template.version,
      title: template.title,
      description: template.description,
      goal: template.goal,
      industryIds: [...template.industryIds],
      unit: template.unit,
      defaultCurrency: template.defaultCurrency,
      pricingModels: [...template.pricingModels],
      defaultConfig: template.defaultConfig,
    };
  }

  @Post("templates/recommend")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async recommendTemplates(@Body() rawBody: unknown): Promise<{
    items: TemplateRecommendationDto[];
  }> {
    const body = parseWithZod(RecommendTemplatesSchema, rawBody);
    return { items: await this.discoveryService.recommend(body) };
  }

  @Post("templates/:templateId/simulate")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async simulateTemplate(
    @Param("templateId") templateId: string,
    @Body() rawBody: unknown,
  ): Promise<SampleSimulationDto> {
    await assertTemplateAvailable(this.prisma, templateId);
    const template = findSystemTemplate(templateId);
    if (!template)
      throw new NotFoundException({
        code: "TEMPLATE_NOT_FOUND",
        message: "Template not found",
      });
    const input = parseWithZod(SimulateWidgetSchema, rawBody);
    return evaluateSampleWidget(
      { ...template.defaultConfig, currency: template.defaultCurrency },
      input.inputs,
    );
  }

  @Get("workspaces/:workspaceId/discovery-sessions")
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async listSessions(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<{ items: DiscoverySessionDto[] }> {
    const items = await this.discoveryService.listSessions(tenant);
    return { items };
  }

  @Post("workspaces/:workspaceId/discovery-sessions")
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store")
  async createSession(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DiscoverySessionDto> {
    const body = parseWithZod(CreateDiscoverySessionSchema, rawBody);
    const created = await this.discoveryService.createSession(tenant, body);
    res.setHeader("ETag", `"${created.revision}"`);
    return created;
  }

  @Get("workspaces/:workspaceId/discovery-sessions/:sessionId")
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async getSession(
    @CurrentTenant() tenant: TenantContext,
    @Param("sessionId") rawSessionId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DiscoverySessionDto> {
    const sessionId = parseWithZod(UuidSchema, rawSessionId);
    const session = await this.discoveryService.getSession(tenant, sessionId);
    res.setHeader("ETag", `"${session.revision}"`);
    return session;
  }

  @Patch("workspaces/:workspaceId/discovery-sessions/:sessionId")
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async updateSession(
    @CurrentTenant() tenant: TenantContext,
    @Param("sessionId") rawSessionId: string,
    @Body() rawBody: unknown,
    @Headers("if-match") ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DiscoverySessionDto> {
    const sessionId = parseWithZod(UuidSchema, rawSessionId);
    const body = parseWithZod(UpdateDiscoverySessionSchema, rawBody);
    const updated = await this.discoveryService.updateSession(
      tenant,
      sessionId,
      body,
      ifMatch,
    );
    res.setHeader("ETag", `"${updated.revision}"`);
    return updated;
  }

  @Post("workspaces/:workspaceId/discovery-sessions/:sessionId/complete")
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async completeOnboarding(
    @CurrentTenant() tenant: TenantContext,
    @Param("sessionId") rawSessionId: string,
    @Body() rawBody: unknown,
    @Headers("if-match") ifMatch: string | undefined,
  ): Promise<CompleteOnboardingResponseDto> {
    const sessionId = parseWithZod(UuidSchema, rawSessionId);
    const body = parseWithZod(CompleteOnboardingSchema, rawBody);
    return this.discoveryService.completeOnboarding(
      tenant,
      sessionId,
      body,
      ifMatch,
    );
  }
}
