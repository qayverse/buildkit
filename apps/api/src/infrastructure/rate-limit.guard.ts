import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { RedisService } from "./redis.service";

const SCRIPT = `local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end; return {count, redis.call('PTTL', KEYS[1])}`;
@Injectable()
export class DistributedRateGuard implements CanActivate {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path.endsWith("/health") || req.method === "OPTIONS") return true;
    if (
      process.env.RATE_LIMIT_ENABLED === "false" &&
      process.env.NODE_ENV !== "production"
    )
      return true;
    const res = context.switchToHttp().getResponse<Response>();
    const sensitive = req.method !== "GET";
    const billingWebhook = req.path.startsWith("/api/v1/webhooks/billing/");
    const billingAction =
      sensitive && /\/workspaces\/[^/]+\/billing(?:\/|$)/.test(req.path);
    const publicSubmission =
      sensitive &&
      /^\/api\/v1\/public\/widgets\/[^/]+\/submissions$/.test(req.path);
    const publicEvaluation =
      sensitive &&
      /^\/api\/v1\/public\/(widgets|previews)\/[^/]+\/evaluate$/.test(req.path);
    const adminAction = req.path === "/api/v1/admin";
    const limit = publicEvaluation
      ? 60
      : publicSubmission
        ? 15
        : adminAction
          ? sensitive
            ? 10
            : 30
          : billingWebhook
            ? 120
            : billingAction
              ? 10
              : sensitive
                ? 30
                : 120;
    const identity = createHash("sha256")
      .update(req.ip ?? req.socket.remoteAddress ?? "unknown")
      .digest("hex");
    const window = 60000;
    const key = `buildkit:limit:${publicEvaluation ? "public-evaluation" : publicSubmission ? "public-submission" : adminAction ? (sensitive ? "admin-write" : "admin-read") : billingWebhook ? "billing-webhook" : billingAction ? "billing-action" : sensitive ? "write" : "read"}:${identity}`;
    try {
      const client = await this.redis.ready();
      const [count, ttl] = (await client.eval(SCRIPT, 1, key, window)) as [
        number,
        number,
      ];
      if (count > limit) {
        res.setHeader("Retry-After", Math.max(1, Math.ceil(ttl / 1000)));
        throw new HttpException(
          {
            code: "RATE_LIMITED",
            message: "Too many requests. Try again later.",
          },
          429,
        );
      }
      return true;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      res.setHeader("Retry-After", 5);
      throw new ServiceUnavailableException({
        code: "LIMITER_UNAVAILABLE",
        message: "Request verification is temporarily unavailable.",
      });
    }
  }
}
