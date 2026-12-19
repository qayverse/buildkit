import { Controller, Get, Header, Inject, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import {
  ActivityQuerySchema,
  OverviewQuerySchema,
  type PageDto,
  SearchQuerySchema,
  type WorkspaceActivityItemDto,
  type WorkspaceOverviewDto,
  type WorkspaceSearchResultDto,
  type WorkspaceUsageSummaryDto,
} from '../common/contracts';
import { parseWithZod } from '../common/zod-validation';
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from '../tenancy/tenant-context';
import { DashboardService } from './dashboard.service';

@Controller('workspaces/:workspaceId')
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class DashboardController {
  constructor(
    @Inject(DashboardService)
    private readonly dashboardService: DashboardService,
  ) {}

  @Get('overview')
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async getOverview(
    @CurrentTenant() tenant: TenantContext,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<WorkspaceOverviewDto> {
    const query = parseWithZod(OverviewQuerySchema, rawQuery);
    return this.dashboardService.getOverview(tenant, query);
  }

  @Get('activity')
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async getActivityFeed(
    @CurrentTenant() tenant: TenantContext,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<PageDto<WorkspaceActivityItemDto>> {
    const query = parseWithZod(ActivityQuerySchema, rawQuery);
    return this.dashboardService.getActivityFeed(tenant, query);
  }

  @Get('usage')
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async getUsageSummary(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<WorkspaceUsageSummaryDto> {
    return this.dashboardService.getUsageSummary(tenant);
  }

  @Get('search')
  @RequireRoles('owner', 'admin', 'editor', 'analyst')
  @Header('Cache-Control', 'no-store')
  async searchWorkspace(
    @CurrentTenant() tenant: TenantContext,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<WorkspaceSearchResultDto> {
    const query = parseWithZod(SearchQuerySchema, rawQuery);
    return this.dashboardService.searchWorkspace(tenant, query);
  }
}
