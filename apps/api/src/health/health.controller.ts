import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse } from '@pagegrove/contracts';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  @Get('live')
  live(): HealthResponse {
    return { status: 'ok', service: 'pagegrove-api', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    try {
      await this.database.ping();
      return { ...this.live(), database: 'up' as const };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}
