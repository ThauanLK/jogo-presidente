import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, dateKey, managedClub, SaveAccess } from '../../persistence/save-access';
import { CalendarService } from '../calendar/calendar.module';
import { ClubService } from '../club/club.module';
import { CompetitionsService } from '../competitions/competitions.module';
import { addDays } from '../competitions/league';
import { EventsService } from '../events/events.module';
import { FacilitiesService } from '../facilities/facilities.module';
import { FinanceService } from '../finance/application/finance.service';
import { savedTurn, type AdvanceTurnDto, type TurnSummaryDto } from './turn.dto';

@Injectable()
export class TurnService {
  constructor(
    private readonly db: PrismaService,
    private readonly access: SaveAccess,
    private readonly calendar: CalendarService,
    private readonly club: ClubService,
    private readonly competitions: CompetitionsService,
    private readonly events: EventsService,
    private readonly facilities: FacilitiesService,
    private readonly finance: FinanceService,
  ) {}

  advance(ownerId: string, saveId: string, requestId: string, command: AdvanceTurnDto): Promise<TurnSummaryDto> {
    return this.db.$transaction(async (tx) => {
      await this.access.lock(ownerId, saveId, tx);
      const save = await this.access.get(ownerId, saveId, tx);
      const prior = await tx.turnAdvance.findUnique({ where: { saveId_requestId: { saveId, requestId } } });
      if (prior) {
        if (dateKey(prior.previousDate) !== command.expectedDate || prior.revision !== command.expectedRevision + 1) {
          throw apiError(409, 'TURN_KEY_REUSED', 'Essa tentativa de avanço já foi usada com outra data ou revisão.');
        }
        return savedTurn(prior.summary);
      }

      const previousDate = currentDate(save);
      if (dateKey(previousDate) !== command.expectedDate || save.revision !== command.expectedRevision) {
        throw apiError(409, 'STALE_TURN', 'A data deste jogo mudou. Atualize o jogo antes de avançar.');
      }

      const gameDate = addDays(previousDate, 1);
      const clubId = managedClub(save).id;
      const { strengths, weeklyPayrollCents } = await this.club.turnInputs(tx, saveId, clubId);
      const { matches, position } = await this.competitions.playDay(tx, save, clubId, gameDate, strengths);
      const commitments = await this.calendar.completeDay(tx, saveId, gameDate);
      const finances = matches.length ? await this.matchdayFinances(tx, saveId, clubId, gameDate, matches, weeklyPayrollCents) :
        { payrollCents: '0', gateCents: '0' };
      const balances = await this.finance.dashboard(tx, saveId, clubId);
      const revision = save.revision + 1;
      const summary: TurnSummaryDto = {
        previousDate: dateKey(previousDate), currentDate: dateKey(gameDate), revision, matches, commitments, position,
        ...finances, cashCents: balances.cashCents,
      };

      await this.events.recordDay(tx, saveId, gameDate, this.dayNotes(summary));
      await tx.gameClock.update({ where: { saveId }, data: { currentDate: gameDate } });
      await tx.gameSave.update({ where: { id: saveId }, data: { revision } });
      await tx.turnAdvance.create({ data: {
        saveId, requestId, previousDate, gameDate, revision, summary: summary as unknown as Prisma.InputJsonObject,
      } });
      return summary;
    }, { isolationLevel: 'ReadCommitted' });
  }

  private async matchdayFinances(
    tx: Prisma.TransactionClient,
    saveId: string,
    clubId: string,
    gameDate: Date,
    matches: TurnSummaryDto['matches'],
    payroll: bigint,
  ) {
    const [stadiumCapacity, supporters] = await Promise.all([
      this.facilities.stadiumCapacity(tx, saveId, clubId),
      tx.stakeholderStanding.findUnique({ where: { saveId_clubId_group: { saveId, clubId, group: 'Torcida' } } }),
    ]);
    return this.finance.recordMatchday(tx, saveId, clubId, gameDate, {
      payroll, stadiumCapacity, fanSupport: supporters?.rating ?? 0,
      homeMatches: matches.filter(({ home }) => home.id === clubId),
    });
  }

  private dayNotes({ commitments, matches, gateCents, payrollCents }: TurnSummaryDto) {
    const notes = commitments.map((title) => ({ type: 'calendar.completed', title, message: 'Compromisso concluído.' }));
    for (const { home, away, score, round } of matches) {
      if (score) notes.push({
        type: 'league.result', title: `Resultado da rodada ${round}`,
        message: `${home.name} ${score.homeGoals} × ${score.awayGoals} ${away.name}`,
      });
    }
    if (payrollCents !== '0') notes.push({
      type: 'finance.payroll', title: 'Folha de pagamento', message: 'Os salários da semana foram lançados em Finanças.',
    });
    if (gateCents !== '0') notes.push({
      type: 'finance.gate', title: 'Receita de bilheteria', message: 'A renda da partida em casa foi lançada em Finanças.',
    });
    return notes;
  }
}
