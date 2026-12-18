import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  type CustomerReceiptDto,
  type LocaleContractDto,
  PublicEvaluateSchema,
  type PublicEvaluationResponseDto,
  PublicSubmissionSchema,
} from '../common/contracts';
import { parseWithZod } from '../common/zod-validation';
import { CustomerRuntimeService } from './customer-runtime.service';
import { getLocaleContract } from './locale-contract';

@Controller('public')
export class CustomerRuntimeController {
  constructor(
    @Inject(CustomerRuntimeService)
    private readonly runtimeService: CustomerRuntimeService,
  ) {}

  @Get('locales/:locale')
  @Header('Cache-Control', 'public, max-age=3600')
  getLocaleContract(@Param('locale') locale: string): LocaleContractDto {
    return getLocaleContract(locale);
  }

  @Post('widgets/:slug/evaluate')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async evaluateWidget(
    @Param('slug') slug: string,
    @Body() rawBody: unknown,
  ): Promise<PublicEvaluationResponseDto> {
    const body = parseWithZod(PublicEvaluateSchema, rawBody ?? {});
    return this.runtimeService.evaluatePublicWidget(slug, body);
  }

  @Post('widgets/:slug/submissions')
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  async submitQuote(
    @Param('slug') slug: string,
    @Body() rawBody: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: Request,
  ): Promise<CustomerReceiptDto> {
    const body = parseWithZod(PublicSubmissionSchema, rawBody);
    const clientIp = req.ip ?? 'unknown';
    return this.runtimeService.submitPublicQuote(
      slug,
      body,
      idempotencyKey,
      clientIp,
    );
  }
}
