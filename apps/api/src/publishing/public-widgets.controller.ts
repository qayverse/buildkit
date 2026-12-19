import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import {
  type ClientApprovalPublicDto,
  type PublicWidgetProjectionDto,
  SubmitClientApprovalSchema,
  PublicEvaluateSchema,
} from "../common/contracts";
import { parseWithZod } from "../common/zod-validation";
import { PublishingService } from "./publishing.service";

@Controller("public")
export class PublicWidgetsController {
  constructor(
    @Inject(PublishingService)
    private readonly publishingService: PublishingService,
  ) {}

  @Get("widgets/:slug")
  @Header("Cache-Control", "public, max-age=30")
  async getPublicWidget(
    @Param("slug") slug: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicWidgetProjectionDto> {
    const { projection, allowedEmbedOrigins } =
      await this.publishingService.getPublicWidgetBySlug(slug);

    const frameAncestors =
      allowedEmbedOrigins.length > 0
        ? `'self' ${allowedEmbedOrigins.join(" ")}`
        : "'none'";
    res.setHeader(
      "Content-Security-Policy",
      `frame-ancestors ${frameAncestors}`,
    );
    return projection;
  }

  @Get("previews/:token")
  @Header("Cache-Control", "no-store")
  async getSecurePreview(
    @Param("token") token: string,
  ): Promise<PublicWidgetProjectionDto> {
    return this.publishingService.getSecurePreviewByToken(token);
  }

  @Post("previews/:token/evaluate")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  evaluatePreview(@Param("token") token: string, @Body() body: unknown) {
    return this.publishingService.evaluateSecurePreview(
      token,
      parseWithZod(PublicEvaluateSchema, body),
    );
  }

  @Get("client-approvals/:token")
  @Header("Cache-Control", "no-store")
  async getClientApproval(
    @Param("token") token: string,
  ): Promise<ClientApprovalPublicDto> {
    return this.publishingService.getClientApprovalByToken(token);
  }

  @Post("client-approvals/:token/respond")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async submitClientApproval(
    @Param("token") token: string,
    @Body() rawBody: unknown,
  ): Promise<ClientApprovalPublicDto> {
    const body = parseWithZod(SubmitClientApprovalSchema, rawBody);
    return this.publishingService.submitClientApproval(token, body);
  }
}
