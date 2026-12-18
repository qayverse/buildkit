import { AdminModule } from "./admin/admin.module";
import { BillingModule } from "./billing/billing.module";
import { CrmModule } from "./crm/crm.module";
import { BusinessModule } from "./business/business.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { AuthoringModule } from "./authoring/authoring.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { DiscoveryModule } from "./discovery/discovery.module";
import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { PublishingModule } from "./publishing/publishing.module";
import { RuntimeModule } from "./runtime/runtime.module";
import { WidgetsModule } from "./widgets/widgets.module";
import { WorkspacesModule } from "./workspaces/workspaces.module";
import { InfrastructureModule } from "./infrastructure/infrastructure.module";

@Module({
  imports: [
    AdminModule,
    BusinessModule,
    BillingModule,
    CrmModule,
    InfrastructureModule,
    PrismaModule,
    AuthModule,
    AuthoringModule,
    DashboardModule,
    DiscoveryModule,
    HealthModule,
    PublishingModule,
    RuntimeModule,
    WidgetsModule,
    WorkspacesModule,
  ],
})
export class AppModule {}
