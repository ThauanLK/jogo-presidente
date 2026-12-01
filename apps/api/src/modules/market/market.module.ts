import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class MarketService {
  constructor(private readonly db: PrismaService) {}

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const reports = await this.db.scoutingReport.findMany({ where: { saveId, clubId }, orderBy: { playerName: 'asc' } });
    return reports.map(({ id, playerName, notes }) => ({ id, label: playerName, detail: notes }));
  }
}

@Module({ providers: [MarketService], exports: [MarketService] })
export class MarketModule {}
