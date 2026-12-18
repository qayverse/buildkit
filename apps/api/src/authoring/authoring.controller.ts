import {
  Body,
  Put,
  PayloadTooLargeException,
  BadRequestException,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import {
  ConfirmExtractedRatesSchema,
  type ConfirmRatesResponseDto,
  type DocumentJobDto,
  type GenerateDraftResponseDto,
  GenerateDraftSchema,
  ProcessDocumentSchema,
  type ProposeEditResponseDto,
  ProposeEditSchema,
  type RateCardDiffDto,
  type RateCardDto,
  RequestUploadUrlSchema,
  type UploadUrlResponseDto,
  UuidSchema,
} from "../common/contracts";
import { parseWithZod } from "../common/zod-validation";
import {
  CurrentTenant,
  RequireRoles,
  type TenantContext,
  WorkspaceAuthGuard,
} from "../tenancy/tenant-context";
import { DocumentJobsService } from "./document-jobs.service";
import { AuthoringService } from "./authoring.service";

@Controller("workspaces/:workspaceId")
@UseGuards(AuthGuard, WorkspaceAuthGuard)
export class AuthoringController {
  constructor(
    @Inject(AuthoringService)
    private readonly authoringService: AuthoringService,
    @Inject(DocumentJobsService)
    private readonly documentJobs: DocumentJobsService,
  ) {}

  @Post("ai/generate-draft")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async generateDraft(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
    @Res({passthrough:true}) response:Response,
  ): Promise<GenerateDraftResponseDto> {
    const body = parseWithZod(GenerateDraftSchema, rawBody);
    const controller = new AbortController();
    const stop=()=>{if(!response.writableFinished)controller.abort()};response.once("close",stop);
    try{return await this.authoringService.generateDraft(tenant, body, controller.signal)}finally{response.off("close",stop)}
  }

  @Post("ai/propose-edit")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async proposeEdit(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
    @Res({passthrough:true}) response:Response,
  ): Promise<ProposeEditResponseDto> {
    const body = parseWithZod(ProposeEditSchema, rawBody);
    const controller = new AbortController();
    const stop=()=>{if(!response.writableFinished)controller.abort()};response.once("close",stop);
    try{return await this.authoringService.proposeEdit(tenant, body, controller.signal)}finally{response.off("close",stop)}
  }

  @Post("rate-cards/upload-url")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store")
  async requestUploadUrl(
    @CurrentTenant() tenant: TenantContext,
    @Body() rawBody: unknown,
  ): Promise<UploadUrlResponseDto> {
    const body = parseWithZod(RequestUploadUrlSchema, rawBody);
    return this.authoringService.requestUploadUrl(tenant, body);
  }

  @Put("rate-cards/jobs/:jobId/content")
  @RequireRoles("owner", "admin", "editor")
  @Header("Cache-Control", "no-store")
  async uploadContent(
    @CurrentTenant() tenant: TenantContext,
    @Param("jobId") rawId: string,
    @Req() request: Request,
  ): Promise<DocumentJobDto> {
    const id = parseWithZod(UuidSchema, rawId);
    if (request.headers["content-type"] !== "application/octet-stream")
      throw new BadRequestException(
        "Upload the selected file as binary content",
      );
    const chunks: Buffer[] = [];
    let size = 0;
    request.setTimeout(20000, () => request.destroy());
    try {
      for await (const chunk of request) {
        const bytes = Buffer.from(chunk);
        size += bytes.length;
        if (size > 10 * 1024 * 1024) {
          request.resume();
          throw new PayloadTooLargeException("Upload exceeds 10 MB");
        }
        chunks.push(bytes);
      }
    } finally {
      request.setTimeout(0);
    }
    return this.authoringService.uploadContent(
      tenant,
      id,
      Buffer.concat(chunks),
    );
  }
  @Post("rate-cards/jobs/:jobId/cancel")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async cancelJob(
    @CurrentTenant() tenant: TenantContext,
    @Param("jobId") rawId: string,
  ) {
    return this.authoringService.cancelDocumentJob(
      tenant,
      parseWithZod(UuidSchema, rawId),
    );
  }

  @Post("rate-cards/jobs/:jobId/process")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async processDocumentJob(
    @CurrentTenant() tenant: TenantContext,
    @Param("jobId") rawJobId: string,
    @Body() rawBody: unknown,
  ): Promise<DocumentJobDto> {
    const jobId = parseWithZod(UuidSchema, rawJobId);
    const body = parseWithZod(ProcessDocumentSchema, rawBody);
    if (Object.keys(body).length === 0)
      return this.documentJobs.enqueue(tenant, jobId);
    return this.authoringService.processDocumentJob(tenant, jobId, body);
  }

  @Get("rate-cards/jobs/:jobId")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async getDocumentJob(
    @CurrentTenant() tenant: TenantContext,
    @Param("jobId") rawJobId: string,
  ): Promise<DocumentJobDto> {
    const jobId = parseWithZod(UuidSchema, rawJobId);
    return this.authoringService.getDocumentJob(tenant, jobId);
  }

  @Post("rate-cards/jobs/:jobId/confirm")
  @RequireRoles("owner", "admin", "editor")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async confirmExtractedRates(
    @CurrentTenant() tenant: TenantContext,
    @Param("jobId") rawJobId: string,
    @Body() rawBody: unknown,
  ): Promise<ConfirmRatesResponseDto> {
    const jobId = parseWithZod(UuidSchema, rawJobId);
    const body = parseWithZod(ConfirmExtractedRatesSchema, rawBody);
    return this.authoringService.confirmExtractedRates(tenant, jobId, body);
  }

  @Get("rate-cards")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async listRateCards(
    @CurrentTenant() tenant: TenantContext,
  ): Promise<{ items: RateCardDto[] }> {
    const items = await this.authoringService.listRateCards(tenant);
    return { items };
  }

  @Get("rate-cards/:rateCardId")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async getRateCard(
    @CurrentTenant() tenant: TenantContext,
    @Param("rateCardId") rawRateCardId: string,
  ): Promise<RateCardDto> {
    const rateCardId = parseWithZod(UuidSchema, rawRateCardId);
    return this.authoringService.getRateCard(tenant, rateCardId);
  }

  @Get("rate-cards/:rateCardId/diff")
  @RequireRoles("owner", "admin", "editor", "analyst")
  @Header("Cache-Control", "no-store")
  async diffRateCardVersions(
    @CurrentTenant() tenant: TenantContext,
    @Param("rateCardId") rawRateCardId: string,
    @Query("fromVersion") rawFrom: string,
    @Query("toVersion") rawTo: string,
  ): Promise<RateCardDiffDto> {
    const rateCardId = parseWithZod(UuidSchema, rawRateCardId);
    const fromVersion = Number(rawFrom);
    const toVersion = Number(rawTo);
    return this.authoringService.diffRateCardVersions(
      tenant,
      rateCardId,
      Number.isInteger(fromVersion) ? fromVersion : 1,
      Number.isInteger(toVersion) ? toVersion : 2,
    );
  }
}
