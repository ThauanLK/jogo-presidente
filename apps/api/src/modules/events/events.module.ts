import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class EventsService {
  constructor(private readonly db: PrismaService) {}

  async recordDay(
    tx: Prisma.TransactionClient,
    saveId: string,
    gameDate: Date,
    notes: { type: string; title: string; message: string }[],
  ) {
    if (notes.length) await tx.gameEvent.createMany({ data: notes.map((note) => ({ ...note, saveId, gameDate })) });
  }

  async overview(saveId: string): Promise<OverviewItem[]> {
    const events = await this.db.gameEvent.findMany({
      where: { saveId }, orderBy: [{ gameDate: 'desc' }, { id: 'asc' }], take: 50,
    });
    return events.map(({ id, title, message, gameDate }) => ({
      id, label: title, detail: message, value: dateKey(gameDate), valueKind: 'date',
    }));
  }
}

@Module({ providers: [EventsService], exports: [EventsService] })
export class EventsModule {}
