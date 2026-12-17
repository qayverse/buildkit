import { Controller, Get } from '@nestjs/common';
import type { HealthDto } from '../common/contracts';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthDto {
    return {
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
    };
  }
}
