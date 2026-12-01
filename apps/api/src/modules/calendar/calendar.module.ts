import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import { PrismaService } from '../../persistence/prisma.service';
import { CompetitionsModule, CompetitionsService } from '../competitions/competitions.module';

@Injectable()
export class CalendarService {
  constructor(private readonly db: PrismaService, private readonly competitions: CompetitionsService) {}

  private async agenda(db: Prisma.TransactionClient, saveId: string, clubId: string, currentDate: Date) {
    const [items, leagues] = await Promise.all([
      db.scheduledItem.findMany({ where: { saveId }, orderBy: [{ dueDate: 'asc' }, { priority: 'asc' }, { id: 'asc' }] }),
      this.competitions.leagues(db, saveId, clubId),
    ]);
    const appointments = items.map(({ id, title, kind, dueDate, completedAt, priority }) => ({
      id, title, date: dateKey(dueDate), priority, detail: `${kind} · ${completedAt ? 'Concluído' : 'Agendado'}`,
    }));
    const fixtures = leagues.flatMap(({ fixtures }) => fixtures);
    const games = fixtures.filter(({ home, away }) => home.id === clubId || away.id === clubId)
      .map(({ id, home, away, gameDate, round, score }) => ({
        id, title: `${home.name} ${score ? `${score.homeGoals} × ${score.awayGoals}` : '×'} ${away.name}`,
        date: gameDate, priority: 10, detail: `Rodada ${round} · ${score ? 'Encerrada' : 'Agendada'}`,
      }));
    const payroll = [...new Set(fixtures.map(({ gameDate }) => gameDate))].map((date) => ({
      id: `payroll:${date}`, title: 'Folha de pagamento', date, priority: 20,
      detail: `Finanças · ${date <= dateKey(currentDate) ? 'Processada' : 'Agendada'}`,
    }));

    return [...appointments, ...games, ...payroll].sort((left, right) =>
      left.date.localeCompare(right.date) || left.priority - right.priority || left.id.localeCompare(right.id),
    );
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    return this.db.$transaction(async (tx) => {
      const clock = await tx.gameClock.findUniqueOrThrow({ where: { saveId } });
      const items = await this.agenda(tx, saveId, clubId, clock.currentDate);
      return items.map(({ id, title, detail, date }) => ({ id, label: title, detail, value: date, valueKind: 'date' }));
    }, { isolationLevel: 'RepeatableRead' });
  }

  async nextItem(db: Prisma.TransactionClient, saveId: string, clubId: string, currentDate: Date) {
    const items = await this.agenda(db, saveId, clubId, currentDate);
    const item = items.find(({ date }) => date > dateKey(currentDate));
    return item ? { title: item.title, date: item.date } : null;
  }

  async completeDay(tx: Prisma.TransactionClient, saveId: string, gameDate: Date) {
    const where = { saveId, dueDate: gameDate, completedAt: null };
    const items = await tx.scheduledItem.findMany({ where, orderBy: [{ priority: 'asc' }, { id: 'asc' }] });
    if (items.length) await tx.scheduledItem.updateMany({ where, data: { completedAt: gameDate } });
    return items.map(({ title }) => title);
  }
}

@Module({ imports: [CompetitionsModule], providers: [CalendarService], exports: [CalendarService] })
export class CalendarModule {}
