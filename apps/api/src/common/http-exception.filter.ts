import { Prisma } from "@prisma/client";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { ErrorDetailDto, ErrorEnvelopeDto } from "./contracts";

export interface RequestWithId extends Request {
  requestId?: string;
}

interface StructuredExceptionBody {
  code?: string;
  message?: string | string[];
  details?: ErrorDetailDto[];
}

function defaultCodeForStatus(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return "BAD_REQUEST";
    case HttpStatus.UNAUTHORIZED:
      return "UNAUTHORIZED";
    case HttpStatus.FORBIDDEN:
      return "FORBIDDEN";
    case HttpStatus.NOT_FOUND:
      return "NOT_FOUND";
    case HttpStatus.CONFLICT:
      return "CONFLICT";
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return "PAYLOAD_TOO_LARGE";
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return "VALIDATION_ERROR";
    case HttpStatus.PRECONDITION_REQUIRED:
      return "PRECONDITION_REQUIRED";
    case HttpStatus.TOO_MANY_REQUESTS:
      return "RATE_LIMITED";
    case HttpStatus.SERVICE_UNAVAILABLE:
      return "SERVICE_UNAVAILABLE";
    default:
      return "INTERNAL_ERROR";
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();
    const requestId = request.requestId ?? "unknown";

    if (
      exception &&
      typeof exception === "object" &&
      "type" in exception &&
      (exception.type === "entity.too.large" ||
        exception.type === "entity.parse.failed")
    ) {
      const oversized = exception.type === "entity.too.large";
      response.status(oversized ? 413 : 400).json({
        error: {
          code: oversized ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
          message: oversized
            ? "Request body exceeds the allowed size"
            : "Malformed JSON body",
          requestId,
        },
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();

      let code = defaultCodeForStatus(status);
      let message = exception.message;
      let details: ErrorDetailDto[] | undefined;

      if (typeof raw === "object" && raw !== null) {
        const body = raw as StructuredExceptionBody;
        if (typeof body.code === "string" && body.code.length > 0) {
          code = body.code;
        }
        if (typeof body.message === "string") {
          message = body.message;
        } else if (Array.isArray(body.message) && body.message.length > 0) {
          message = body.message.join("; ");
        }
        if (Array.isArray(body.details)) {
          details = body.details;
        }
      }

      const envelope: ErrorEnvelopeDto = {
        error: {
          code,
          message,
          requestId,
          ...(details ? { details } : {}),
        },
      };

      response.status(status).json(envelope);
      return;
    }

    if (
      exception instanceof Prisma.PrismaClientKnownRequestError ||
      exception instanceof Prisma.PrismaClientUnknownRequestError
    ) {
      const marker = JSON.stringify({
        message: exception.message,
        meta: "meta" in exception ? exception.meta : null,
      });
      const limited = /\bBK402\b/.test(marker),
        unconfigured = /\bBK503\b/.test(marker);
      if (limited || unconfigured) {
        response
          .status(limited ? 402 : 503)
          .json({
            error: {
              code: limited ? "PLAN_LIMIT_REACHED" : "BILLING_NOT_CONFIGURED",
              message: limited
                ? (request.path.includes("/public/") ? "This business cannot accept more inquiries right now. Please contact the business directly." : "Your current plan capacity has been reached. Review usage and plan options in workspace billing.")
                : "Approved billing configuration is required",
              requestId,
            },
          });
        return;
      }
    }
    const envelope: ErrorEnvelopeDto = {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
        requestId,
      },
    };
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(envelope);
  }
}
