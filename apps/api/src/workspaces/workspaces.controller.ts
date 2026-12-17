import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedPrincipal } from '../auth/auth.types';
import { CurrentPrincipal } from '../auth/current-principal.decorator';
import {
  type BusinessProfileDto,
  CreateWorkspaceSchema,
  type PageDto,
  PaginationQuerySchema,
  UpdateBusinessProfileSchema,
  type WorkspaceDto,
} from '../common/contracts';
import { parseWithZod } from '../common/zod-validation';
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from '../tenancy/tenant-context';
import { WorkspacesService } from './workspaces.service';

@Controller('workspaces')
@UseGuards(AuthGuard)
export class WorkspacesController {
  constructor(
    @Inject(WorkspacesService)
    private readonly workspacesService: WorkspacesService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async listWorkspaces(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<PageDto<WorkspaceDto>> {
    const query = parseWithZod(PaginationQuerySchema, rawQuery);
    return this.workspacesService.listForUser(principal.userId, query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  async createWorkspace(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() rawBody: unknown,
  ): Promise<WorkspaceDto> {
    const body = parseWithZod(CreateWorkspaceSchema, rawBody);
    return this.workspacesService.createWorkspace(principal.userId, body);
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async getWorkspace(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<WorkspaceDto> {
    return this.workspacesService.getWorkspace(tenant);
  }

  @Get(':workspaceId/profile')
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async getBusinessProfile(
    @CurrentTenant() tenant: TenantContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BusinessProfileDto> {
    const profile = await this.workspacesService.getBusinessProfile(tenant);
    res.setHeader('ETag', `"${profile.revision}"`);
    return profile;
  }

  @Patch(':workspaceId/profile')
  @UseGuards(WorkspaceAuthGuard)
  @RequireRoles('owner', 'admin', 'editor')
  @Header('Cache-Control', 'no-store')
  async updateBusinessProfile(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BusinessProfileDto> {
    const body = parseWithZod(UpdateBusinessProfileSchema, rawBody);
    const updated = await this.workspacesService.updateBusinessProfile(
      tenant,
      body,
      ifMatch,
    );
    res.setHeader('ETag', `"${updated.revision}"`);
    return updated;
  }
}
