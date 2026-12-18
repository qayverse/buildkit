import { PolarAdapter } from "./polar.adapter";
import { Global, Module } from "@nestjs/common";
import { BillingService } from "./billing.service";
import { EntitlementsService } from "./entitlements.service";
import {
  BillingController,
  BillingWebhookController,
} from "./billing.controller";
@Global()
@Module({
  providers: [BillingService, EntitlementsService, PolarAdapter],
  controllers: [BillingController, BillingWebhookController],
  exports: [EntitlementsService],
})
export class BillingModule {}
