import {
  Body,
  Controller,
  Delete,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import {
  type ClientApprovalCreatedDto,
  CreateClientApprovalSchema,
  CreatePreviewTokenSchema,
  type DistributionConfigDto,
  type PreviewTokenCreatedDto,
  PublishWidgetSchema,
  RollbackWidgetSchema,
  UuidSchema,
  type WidgetVersionDto,
} from '../common/contracts';
import { parseWithZod } from '../common/zod-validation';
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from '../tenancy/tenant-context';
import { PublishingService } from './publishing.service';

@Controller('workspaces/:workspaceId')
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class PublishingController {
  constructor(
    @Inject(PublishingService)
    private readonly publishingService: PublishingService,
  ) {}

  @Post('widgets/:widgetId/versions/:versionId/approve')
  @RequireRoles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async approveVersion(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Param('versionId') rawVersionId: string,
  ): Promise<WidgetVersionDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const versionId = parseWithZod(UuidSchema, rawVersionId);
    return this.publishingService.approveVersion(tenant, widgetId, versionId);
  }

  @Post('widgets/:widgetId/publish')
  @RequireRoles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async publishWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Body() rawBody: unknown,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<DistributionConfigDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(PublishWidgetSchema, rawBody);
    const dist = await this.publishingService.publishWidget(
      tenant,
      widgetId,
      body,
      ifMatch,
    );
    res.setHeader('ETag', `"${dist.versionNumber}"`);
    return dist;
  }

  @Post('widgets/:widgetId/unpublish')
  @RequireRoles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async unpublishWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Headers('if-match') ifMatch: string | undefined,
  ): Promise<{ widgetId: string; status: 'draft' }> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    return this.publishingService.unpublishWidget(tenant, widgetId, ifMatch);
  }

  @Post('widgets/:widgetId/rollback')
  @RequireRoles('owner', 'admin')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async rollbackWidget(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Body() rawBody: unknown,
    @Headers('if-match') ifMatch: string | undefined,
  ): Promise<DistributionConfigDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(RollbackWidgetSchema, rawBody);
    return this.publishingService.rollbackWidget(
      tenant,
      widgetId,
      body,
      ifMatch,
    );
  }

  @Post('widgets/:widgetId/preview-links')
  @RequireRoles('owner', 'admin', 'editor')
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  async createPreviewToken(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Body() rawBody: unknown,
  ): Promise<PreviewTokenCreatedDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(CreatePreviewTokenSchema, rawBody);
    return this.publishingService.createPreviewToken(tenant, widgetId, body);
  }

  @Delete('preview-links/:tokenId')
  @RequireRoles('owner', 'admin', 'editor')
  @Header('Cache-Control', 'no-store')
  async revokePreviewToken(
    @CurrentTenant() tenant: TenantContext,
    @Param('tokenId') rawTokenId: string,
  ): Promise<{ id: string; revoked: true }> {
    const tokenId = parseWithZod(UuidSchema, rawTokenId);
    return this.publishingService.revokePreviewToken(tenant, tokenId);
  }

  @Post('widgets/:widgetId/client-approvals')
  @RequireRoles('owner', 'admin', 'editor')
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  async createClientApproval(
    @CurrentTenant() tenant: TenantContext,
    @Param('widgetId') rawWidgetId: string,
    @Body() rawBody: unknown,
  ): Promise<ClientApprovalCreatedDto> {
    const widgetId = parseWithZod(UuidSchema, rawWidgetId);
    const body = parseWithZod(CreateClientApprovalSchema, rawBody);
    return this.publishingService.createClientApprovalRequest(
      tenant,
      widgetId,
      body,
    );
  }

  @Delete('client-approvals/:approvalId')
  @RequireRoles('owner', 'admin', 'editor')
  @Header('Cache-Control', 'no-store')
  async revokeClientApproval(
    @CurrentTenant() tenant: TenantContext,
    @Param('approvalId') rawApprovalId: string,
  ): Promise<{ id: string; status: 'revoked' }> {
    const approvalId = parseWithZod(UuidSchema, rawApprovalId);
    return this.publishingService.revokeClientApproval(tenant, approvalId);
  }
}
