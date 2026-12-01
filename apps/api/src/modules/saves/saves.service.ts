import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, dateKey, managedClub, SaveAccess, SaveRecord, summaryInclude } from '../../persistence/save-access';
import { CalendarService } from '../calendar/calendar.module';
import { CompetitionsService } from '../competitions/competitions.module';
import { FinanceService } from '../finance/application/finance.service';
import { savedTurn } from '../turn/turn.dto';
import { createInitialScenario } from './initial-scenario';
import { DashboardDto, SaveSummaryDto } from './saves.dto';

function toSummary(save: SaveRecord): SaveSummaryDto {
  return {
    id: save.id,
    name: save.name,
    clubName: managedClub(save).name,
    currentDate: dateKey(currentDate(save)),
    revision: save.revision,
  };
}

@Injectable()
export class SavesService {
  constructor(
    private readonly db: PrismaService,
    private readonly access: SaveAccess,
    private readonly finance: FinanceService,
    private readonly calendar: CalendarService,
    private readonly competitions: CompetitionsService,
  ) {}

  async list(ownerId: string): Promise<SaveSummaryDto[]> {
    const saves = await this.db.gameSave.findMany({
      where: { ownerId }, include: summaryInclude, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return saves.map(toSummary);
  }

  async create(ownerId: string, name: string): Promise<SaveSummaryDto> {
    return this.db.$transaction(async (tx) => {
      const { id } = await tx.gameSave.create({ data: { ownerId, name, seed: randomUUID() }, select: { id: true } });
      await createInitialScenario(tx, id);
      return toSummary(await this.access.get(ownerId, id, tx));
    });
  }

  async dashboard(ownerId: string, saveId: string): Promise<DashboardDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      const clubId = managedClub(save).id;
      const [balances, fans, nextItem, lastTurn] = await Promise.all([
        this.finance.dashboard(tx, saveId, clubId),
        tx.stakeholderStanding.findUnique({ where: { saveId_clubId_group: { saveId, clubId, group: 'Torcida' } } }),
        this.calendar.nextItem(tx, saveId, clubId, currentDate(save)),
        tx.turnAdvance.findFirst({ where: { saveId }, orderBy: { gameDate: 'desc' } }),
      ]);
      return {
        ...toSummary(save),
        ...balances,
        fanSupport: fans?.rating ?? 0,
        nextItem,
        lastTurn: lastTurn ? savedTurn(lastTurn.summary) : null,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  async leagues(ownerId: string, saveId: string) {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.competitions.leagues(tx, saveId, managedClub(save).id);
    }, { isolationLevel: 'RepeatableRead' });
  }
}
