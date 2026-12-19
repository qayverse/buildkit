import {
  NotificationsController,
  UnsubscribeController,
} from "./notifications.controller";
import { Module } from "@nestjs/common";
import { CrmService } from "./crm.service";
import { CrmController, PublicAnalyticsController } from "./crm.controller";
@Module({
  providers: [CrmService],
  controllers: [
    CrmController,
    PublicAnalyticsController,
    NotificationsController,
    UnsubscribeController,
  ],
  exports: [CrmService],
})
export class CrmModule {}
