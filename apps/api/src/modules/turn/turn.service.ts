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
import { MarketService } from '../market/market.module';
import { StakeholdersService } from '../stakeholders/stakeholders.module';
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
    private readonly stakeholders: StakeholdersService,
    private readonly market: MarketService,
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
      if (await tx.presidentialDecision.findUnique({ where: { saveId_requestId: { saveId, requestId } }, select: { requestId: true } })) {
        throw apiError(409, 'TURN_KEY_REUSED', 'Essa chave já foi usada em uma decisão presidencial.');
      }

      const previousDate = currentDate(save);
      if (dateKey(previousDate) !== command.expectedDate || save.revision !== command.expectedRevision) {
        throw apiError(409, 'STALE_TURN', 'O estado deste jogo mudou. Atualize o jogo antes de avançar.');
      }

      const gameDate = addDays(previousDate, 1);
      const clubId = managedClub(save).id;
      await this.finance.settleDay(tx, saveId, gameDate);
      const payrollCents = await this.finance.payMonthlyPayroll(tx, saveId, clubId, gameDate);
      const activityNotes = [...await this.market.processDay(tx, saveId, clubId, gameDate), ...await this.facilities.processDay(tx, saveId, gameDate)];
      const reserveDeposit = await this.finance.processReserveDeposit(tx, saveId, clubId, gameDate);
      const { strengths } = await this.club.turnInputs(tx, saveId);
      const { matches, position, targetPosition, seasonFinished } = await this.competitions.playDay(tx, save, clubId, gameDate, strengths);
      const commitments = await this.calendar.completeDay(tx, saveId, gameDate);
      const homeMatches = matches.filter(({ home }) => home.id === clubId);
      const gateCents = homeMatches.length ? await this.matchdayGate(tx, saveId, clubId, gameDate, homeMatches) : '0';
      const balances = await this.finance.dashboard(tx, saveId, clubId);
      const revision = save.revision + 1;
      const summary: TurnSummaryDto = {
        previousDate: dateKey(previousDate), currentDate: dateKey(gameDate), revision, matches, commitments, position,
        payrollCents, gateCents, cashCents: balances.cashCents,
        ...(reserveDeposit ? { reserveDeposit } : {}),
        ...(activityNotes.length ? { activities: activityNotes.map(({ message }) => message) } : {}),
      };
      const clubMatch = matches.find(({ home, away }) => home.id === clubId || away.id === clubId);
      if ((clubMatch?.score || seasonFinished) && position !== null && targetPosition !== null) {
        const margin = clubMatch?.score ?
          (clubMatch.score.homeGoals - clubMatch.score.awayGoals) * (clubMatch.home.id === clubId ? 1 : -1) : 0;
        const meetsGoal = position <= targetPosition;
        const boardChange = (meetsGoal ? 1 : -1) * (seasonFinished ? 4 : 1);
        summary.reaction = {
          ...await this.stakeholders.react(tx, saveId, clubId, Math.sign(margin) * 3, boardChange),
          seasonGoalReached: seasonFinished ? meetsGoal : null,
        };
      }

      await this.events.recordDay(tx, saveId, gameDate, [...activityNotes, ...this.dayNotes(summary)]);
      await tx.gameClock.update({ where: { saveId }, data: { currentDate: gameDate } });
      await tx.gameSave.update({ where: { id: saveId }, data: { revision } });
      await tx.turnAdvance.create({ data: {
        saveId, requestId, previousDate, gameDate, revision, summary: summary as unknown as Prisma.InputJsonObject,
      } });
      return summary;
    }, { isolationLevel: 'ReadCommitted' });
  }

  private async matchdayGate(
    tx: Prisma.TransactionClient,
    saveId: string,
    clubId: string,
    gameDate: Date,
    homeMatches: TurnSummaryDto['matches'],
  ) {
    const [stadiumCapacity, supporters] = await Promise.all([
      this.facilities.stadiumCapacity(tx, saveId, clubId),
      tx.stakeholderStanding.findUnique({ where: { saveId_clubId_group: { saveId, clubId, group: 'Torcida' } } }),
    ]);
    return this.finance.recordGateReceipts(tx, saveId, clubId, gameDate, {
      stadiumCapacity, fanSupport: supporters?.rating ?? 0, homeMatches,
    });
  }

  private dayNotes({ commitments, matches, gateCents, payrollCents, reaction, reserveDeposit }: TurnSummaryDto) {
    const notes: Parameters<EventsService['recordDay']>[3] = commitments.map((title) => ({
      type: 'calendar.completed', title, message: 'Compromisso concluído.',
    }));
    if (reserveDeposit) notes.push({
      type: 'finance.reserve-monthly',
      title: reserveDeposit.deposited ? 'Depósito mensal na reserva' : 'Depósito na reserva adiado',
      message: reserveDeposit.deposited ? `O depósito para “${reserveDeposit.objective}” foi registrado em Finanças.` :
        `O caixa ficou abaixo do depósito para “${reserveDeposit.objective}”. A próxima tentativa será no mês seguinte.`,
      priority: reserveDeposit.deposited ? 0 : 2,
    });
    for (const { home, away, score, round } of matches) {
      if (score) notes.push({
        type: 'league.result', title: `Resultado da rodada ${round}`,
        message: `${home.name} ${score.homeGoals} × ${score.awayGoals} ${away.name}`,
      });
    }
    if (payrollCents !== '0') notes.push({
      type: 'finance.payroll', title: 'Folha salarial mensal', message: 'Os salários do mês anterior foram lançados no extrato do caixa.',
    });
    if (gateCents !== '0') notes.push({
      type: 'finance.gate', title: 'Receita de bilheteria', message: 'A renda da partida em casa foi lançada em Finanças.',
    });
    if (reaction) {
      const signed = (points: number) => points > 0 ? `+${points}` : String(points);
      notes.push({
        type: 'stakeholders.matchday', title: 'Repercussão da rodada',
        message: `Torcida ${signed(reaction.fanChange)} pontos. Conselho ${signed(reaction.boardChange)} pontos.`,
      });
      if (reaction.seasonGoalReached !== null) notes.push({
        type: 'league.objective', title: 'Balanço da temporada',
        message: reaction.seasonGoalReached ? 'O clube cumpriu a meta de classificação.' : 'O clube terminou fora da meta de classificação.',
      });
    }
    return notes;
  }
}
