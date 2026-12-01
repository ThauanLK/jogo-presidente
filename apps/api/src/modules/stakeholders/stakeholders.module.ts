import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class StakeholdersService {
  constructor(private readonly db: PrismaService) {}

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const standings = await this.db.stakeholderStanding.findMany({ where: { saveId, clubId }, orderBy: { group: 'asc' } });
    return standings.map(({ id, group, rating }) => ({
      id, label: group, detail: 'Relacionamento com o clube', value: String(rating), valueKind: 'score',
    }));
  }
}

@Module({ providers: [StakeholdersService], exports: [StakeholdersService] })
export class StakeholdersModule {}
