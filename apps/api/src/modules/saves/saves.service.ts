import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, dateKey, managedClub, SaveAccess, SaveRecord, summaryInclude } from '../../persistence/save-access';
import { CalendarService } from '../calendar/calendar.module';
import { CompetitionsService } from '../competitions/competitions.module';
import { FinanceService } from '../finance/application/finance.service';
import { savedDecision } from '../presidency/presidency.dto';
import { StakeholdersService } from '../stakeholders/stakeholders.module';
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
    private readonly stakeholders: StakeholdersService,
  ) {}

  async list(ownerId: string): Promise<SaveSummaryDto[]> {
    const saves = await this.db.gameSave.findMany({
      where: { ownerId }, include: summaryInclude, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return saves.map(toSummary);
  }

  async create(ownerId: string, name: string): Promise<SaveSummaryDto> {
    return this.db.$transaction(async (tx) => {
      const { id, seed } = await tx.gameSave.create({ data: { ownerId, name, seed: randomUUID() }, select: { id: true, seed: true } });
      await createInitialScenario(tx, id, seed);
      return toSummary(await this.access.get(ownerId, id, tx));
    });
  }

  async dashboard(ownerId: string, saveId: string): Promise<DashboardDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      const clubId = managedClub(save).id;
      const [balances, ratings, nextItem, lastTurn, lastDecision, pendingDecisions, objective, unreadMessages] = await Promise.all([
        this.finance.dashboard(tx, saveId, clubId),
        this.stakeholders.ratings(tx, saveId, clubId),
        this.calendar.nextItem(tx, saveId, clubId, currentDate(save)),
        tx.turnAdvance.findFirst({ where: { saveId }, orderBy: { gameDate: 'desc' } }),
        tx.presidentialDecision.findFirst({ where: { saveId }, orderBy: { revision: 'desc' } }),
        tx.eventDecision.count({ where: { saveId, answer: null } }),
        this.competitions.seasonObjective(tx, saveId, clubId),
        tx.gameEvent.count({ where: { saveId, readAt: null } }),
      ]);
      return {
        ...toSummary(save),
        ...balances,
        ...ratings,
        nextItem,
        lastTurn: lastTurn ? savedTurn(lastTurn.summary) : null,
        lastDecision: lastDecision ? savedDecision(lastDecision.summary, lastDecision.fingerprint) : null,
        pendingDecisions,
        unreadMessages,
        objective,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  async competitionSeasons(ownerId: string, saveId: string) {
    return this.db.$transaction(async (tx) => {
      await this.access.get(ownerId, saveId, tx);
      const rows = await tx.competitionEdition.groupBy({ by: ['season'], where: { saveId }, orderBy: { season: 'desc' } });
      return rows.map(({ season }) => season);
    }, { isolationLevel: 'RepeatableRead' });
  }

  async leagues(ownerId: string, saveId: string, season?: number) {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.competitions.leagues(tx, saveId, managedClub(save).id, true, season);
    }, { isolationLevel: 'RepeatableRead' });
  }
}
