import { Controller, Get } from '@nestjs/common';
import { apiError } from './errors';
import { Public } from './modules/auth/auth.guard';
import { PrismaService } from './persistence/prisma.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ready' };
    } catch {
      throw apiError(503, 'DATABASE_UNAVAILABLE', 'O banco de dados está indisponível.');
    }
  }
}
