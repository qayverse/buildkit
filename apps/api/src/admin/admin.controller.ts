import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { AuthGuard } from "../auth/auth.guard";
import { CurrentPrincipal } from "../auth/current-principal.decorator";
import type { AuthenticatedPrincipal } from "../auth/auth.types";
import { parseWithZod } from "../common/zod-validation";
import { AdminService } from "./admin.service";

const Action = z
  .object({
    collection: z.enum(["users", "workspaces", "templates", "services"]),
    id: z.string().min(1).max(100),
    action: z.enum([
      "suspend",
      "restore",
      "activate-template",
      "retire-template",
      "refresh-health",
    ]),
    reason: z.string().trim().min(5).max(1000),
    scope: z.uuid(),
  })
  .strict();
@Controller("admin")
@UseGuards(AuthGuard)
export class AdminController {
  constructor(@Inject(AdminService) private readonly service: AdminService) {}
  @Get()
  @Header("Cache-Control", "private, no-store")
  get(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query() query: unknown,
  ) {
    const { scope } = parseWithZod(
      z.object({ scope: z.uuid().optional() }).strict(),
      query,
    );
    return this.service.view(principal, scope);
  }
  @Post()
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  post(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Body() raw: unknown,
    @Headers("if-match") revision: unknown,
    @Headers("idempotency-key") operation: unknown,
  ) {
    const input = parseWithZod(Action, raw);
    if (["users", "workspaces"].includes(input.collection))
      parseWithZod(z.uuid(), input.id);
    return this.service.change(principal, {
      ...input,
      revision: parseWithZod(z.string().min(1).max(128), revision),
      operationId: parseWithZod(z.uuid(), operation),
    });
  }
}
