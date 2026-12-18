import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import {
  CurrentTenant,
  RequireRoles,
  WorkspaceAuthGuard,
  type TenantContext,
} from "../tenancy/tenant-context";
import { parseWithZod } from "../common/zod-validation";
import { UuidSchema } from "../common/contracts";
import { BillingInput } from "./contracts";
import { BillingService } from "./billing.service";
@Controller("workspaces/:workspaceId/billing")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
@RequireRoles("owner")
export class BillingController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}
  @Get() overview(@CurrentTenant() tenant: TenantContext) {
    return this.billing.overview(tenant);
  }
  @Post() @HttpCode(200) command(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: unknown,
    @Headers("idempotency-key") key: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    return this.billing.command(
      tenant,
      parseWithZod(BillingInput, body),
      parseWithZod(UuidSchema, key),
      revision,
    );
  }
  @Post("checkout") @HttpCode(200) checkout(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: unknown,
    @Headers("idempotency-key") key: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    const input = parseWithZod(BillingInput.omit({ action: true }), body);
    return this.billing.command(
      tenant,
      { ...input, action: "checkout" },
      parseWithZod(UuidSchema, key),
      revision,
    );
  }
  @Post("portal") @HttpCode(200) portal(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: unknown,
    @Headers("idempotency-key") key: string,
    @Headers("if-match") revision: string | undefined,
  ) {
    const input = parseWithZod(
      BillingInput.extend({
        action: z.enum([
          "cancel",
          "resume",
          "payment-method",
          "payment-recovery",
        ]),
      }),
      body,
    );
    return this.billing.command(
      tenant,
      input,
      parseWithZod(UuidSchema, key),
      revision,
    );
  }
  @Get("sessions/:id") session(
    @CurrentTenant() tenant: TenantContext,
    @Param("id") id: string,
  ) {
    return this.billing.session(tenant, parseWithZod(UuidSchema, id));
  }
  @Post("sessions/:id/complete") @HttpCode(200) complete(
    @CurrentTenant() tenant: TenantContext,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parseWithZod(
      z
        .object({
          outcome: z.enum(["success", "failure", "cancel", "advance-period"]),
        })
        .strict(),
      body,
    );
    return this.billing.settle(
      tenant,
      parseWithZod(UuidSchema, id),
      input.outcome,
    );
  }
  @Get("invoices/:id") @Header("Cache-Control", "no-store") invoice(
    @CurrentTenant() tenant: TenantContext,
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    return this.billing.invoice(tenant, parseWithZod(UuidSchema, id), res);
  }
}
@Controller("webhooks/billing")
export class BillingWebhookController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}
  @Post(":provider") @HttpCode(200) receive(
    @Param("provider") provider: string,
    @Headers("billing-signature") signature: string,
    @Req() request: Request,
  ) {
    if (!Buffer.isBuffer(request.body))
      throw new BadRequestException("Raw billing payload required");
    return this.billing.webhook(
      provider,
      request.body,
      signature ?? "",
      Object.fromEntries(
        ["webhook-id", "webhook-timestamp", "webhook-signature"].map((key) => [
          key,
          String(request.headers[key] ?? ""),
        ]),
      ),
    );
  }
}
