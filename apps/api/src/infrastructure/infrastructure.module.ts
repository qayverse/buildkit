import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { RedisService } from "./redis.service";
import { DistributedRateGuard } from "./rate-limit.guard";
import { JobsService } from "./jobs.service";

@Global()
@Module({
  providers: [
    RedisService,
    JobsService,
    { provide: APP_GUARD, useClass: DistributedRateGuard },
  ],
  exports: [RedisService, JobsService],
})
export class InfrastructureModule {}
