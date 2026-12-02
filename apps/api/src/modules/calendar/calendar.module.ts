import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import { PrismaService } from '../../persistence/prisma.service';
import { CompetitionsModule, CompetitionsService } from '../competitions/competitions.module';

@Injectable()
export class CalendarService {
  constructor(private readonly db: PrismaService, private readonly competitions: CompetitionsService) {}

  private async agenda(db: Prisma.TransactionClient, saveId: string, clubId: string, season: number) {
    const leagues = await this.competitions.leagues(db, saveId, clubId, false, season);
    const games = leagues.flatMap(({ fixtures, name }) => fixtures.filter(({ home, away }) => home.id === clubId || away.id === clubId)
      .map(({ id, home, away, gameDate, round, phase, score }) => ({
        id, title: `${home.name} ${score ? `${score.homeGoals} × ${score.awayGoals}` : '×'} ${away.name}`,
        date: gameDate, detail: `${phase ?? `Rodada ${round}`} · ${name} · ${score ? 'Encerrada' : 'Agendada'}`,
      })));
    return games.sort((left, right) =>
      left.date.localeCompare(right.date) || left.id.localeCompare(right.id),
    );
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    return this.db.$transaction(async (tx) => {
      const clock = await tx.gameClock.findUniqueOrThrow({ where: { saveId }, select: { currentDate: true } });
      const items = await this.agenda(tx, saveId, clubId, clock.currentDate.getUTCFullYear());
      return items.map(({ id, title, detail, date }) => ({ id, label: title, detail, value: date, valueKind: 'date' }));
    }, { isolationLevel: 'RepeatableRead' });
  }

  async nextItem(db: Prisma.TransactionClient, saveId: string, clubId: string, currentDate: Date) {
    const items = await this.agenda(db, saveId, clubId, currentDate.getUTCFullYear());
    const item = items.find(({ date }) => date > dateKey(currentDate));
    return item ? { title: item.title, date: item.date } : null;
  }

  async completeDay(tx: Prisma.TransactionClient, saveId: string, gameDate: Date) {
    const where = { saveId, dueDate: gameDate, completedAt: null };
    const items = await tx.scheduledItem.findMany({ where, orderBy: [{ priority: 'asc' }, { id: 'asc' }] });
    if (items.length) await tx.scheduledItem.updateMany({ where, data: { completedAt: gameDate } });
    return items.filter(({ kind }) => !['Observação', 'Transferência', 'Obra'].includes(kind)).map(({ title }) => title);
  }
}

@Module({ imports: [CompetitionsModule], providers: [CalendarService], exports: [CalendarService] })
export class CalendarModule {}
