import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class StakeholdersService {
  constructor(private readonly db: PrismaService) {}

  async ratings(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const rows = await db.stakeholderStanding.findMany({ where: { saveId, clubId, group: { in: ['Torcida', 'Conselho'] } } });
    return { fanSupport: rows.find(({ group }) => group === 'Torcida')?.rating ?? 0,
      boardConfidence: rows.find(({ group }) => group === 'Conselho')?.rating ?? 0 };
  }

  async react(db: Prisma.TransactionClient, saveId: string, clubId: string, fans: number, board: number) {
    const before = await this.ratings(db, saveId, clubId);
    const changes = [
      { group: 'Torcida', delta: fans, before: before.fanSupport },
      { group: 'Conselho', delta: board, before: before.boardConfidence },
    ];
    const [fanChange, boardChange] = await Promise.all(changes.map(async ({ group, delta, before }) => {
      const rating = Math.min(100, Math.max(0, before + delta));
      if (rating !== before) await db.stakeholderStanding.upsert({
        where: { saveId_clubId_group: { saveId, clubId, group } },
        update: { rating }, create: { saveId, clubId, group, rating },
      });
      return rating - before;
    }));
    return { fanChange, boardChange };
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const standings = await this.db.stakeholderStanding.findMany({ where: { saveId, clubId }, orderBy: { group: 'asc' } });
    return standings.map(({ id, group, rating }) => ({
      id, label: group, detail: 'Relacionamento com o clube', value: String(rating), valueKind: 'score',
    }));
  }
}

@Module({ providers: [StakeholdersService], exports: [StakeholdersService] })
export class StakeholdersModule {}
