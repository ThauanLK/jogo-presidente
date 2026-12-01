import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, dateKey, managedClub, SaveAccess } from '../../persistence/save-access';
import { ClubService, coachCandidates } from '../club/club.module';
import { CompetitionsService } from '../competitions/competitions.module';
import { EventsService } from '../events/events.module';
import { FinanceService } from '../finance/application/finance.service';
import { budgetCategories } from '../finance/domain/budget';
import { StakeholdersService } from '../stakeholders/stakeholders.module';
import { savedDecision, type DecisionSummaryDto, type PresidencyDto, type PresidentialCommandDto } from './presidency.dto';

interface DecisionContext {
  tx: Prisma.TransactionClient;
  saveId: string;
  clubId: string;
  gameDate: Date;
  requestId: string;
}

function invalidDecision() {
  return apiError(400, 'INVALID_DECISION', 'Revise os dados da decisão.');
}

function difference(after: string, before: string): string {
  return (BigInt(after) - BigInt(before)).toString();
}

@Injectable()
export class PresidencyService {
  constructor(
    private readonly db: PrismaService,
    private readonly access: SaveAccess,
    private readonly finance: FinanceService,
    private readonly club: ClubService,
    private readonly competitions: CompetitionsService,
    private readonly stakeholders: StakeholdersService,
    private readonly events: EventsService,
  ) {}

  read(ownerId: string, saveId: string): Promise<PresidencyDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      const clubId = managedClub(save).id;
      const [balances, coach, objective, events, records, planning] = await Promise.all([
        this.finance.dashboard(tx, saveId, clubId), this.club.currentCoach(tx, saveId, clubId),
        this.competitions.seasonObjective(tx, saveId, clubId), this.events.decisions(tx, saveId),
        tx.presidentialDecision.findMany({ where: { saveId }, orderBy: { revision: 'desc' }, take: 30 }),
        this.finance.planning(tx, saveId, clubId),
      ]);
      return {
        revision: save.revision, balances, coach, objective, events,
        candidates: coachCandidates.filter(({ name }) => name !== coach?.name),
        history: records.map(({ summary, fingerprint }) => savedDecision(summary, fingerprint)),
        ...planning,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  execute(ownerId: string, saveId: string, requestId: string, command: PresidentialCommandDto): Promise<DecisionSummaryDto> {
    const eventId = command.eventId?.toLowerCase();
    const purpose = command.purpose?.trim();
    const legacyFields = [command.expectedRevision, command.action, command.choice, command.amountCents, eventId];
    const allocations = command.allocations;
    const extended = allocations !== undefined || command.percentage !== undefined || purpose !== undefined;
    const fingerprint = extended ? 'sha256:' + createHash('sha256').update(JSON.stringify([
      ...legacyFields, allocations && budgetCategories.map((category) => allocations[category]), command.percentage, purpose,
    ])).digest('hex') : JSON.stringify(legacyFields);

    return this.db.$transaction(async (tx) => {
      await this.access.lock(ownerId, saveId, tx);
      const save = await this.access.get(ownerId, saveId, tx);
      const key = { saveId, requestId };
      const prior = await tx.presidentialDecision.findUnique({ where: { saveId_requestId: key } });
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw apiError(409, 'DECISION_KEY_REUSED', 'Essa chave já foi usada em outra decisão.');
        return savedDecision(prior.summary);
      }
      if (await tx.turnAdvance.findUnique({ where: { saveId_requestId: key }, select: { requestId: true } })) {
        throw apiError(409, 'DECISION_KEY_REUSED', 'Essa chave já foi usada em um avanço de dia.');
      }
      if (save.revision !== command.expectedRevision) throw apiError(409, 'STALE_DECISION', 'O jogo mudou. Atualize a página antes de decidir.');

      const clubId = managedClub(save).id;
      const gameDate = currentDate(save);
      const before = await this.finance.dashboard(tx, saveId, clubId);
      const action = await this.apply({ tx, saveId, clubId, gameDate, requestId }, { ...command, eventId, purpose });
      const [balances, reactions] = await Promise.all([
        this.finance.dashboard(tx, saveId, clubId),
        this.stakeholders.react(tx, saveId, clubId, action.fanChange, action.boardChange),
      ]);
      const revision = save.revision + 1;
      const summary: DecisionSummaryDto = {
        id: requestId, revision, gameDate: dateKey(gameDate), title: action.title, message: action.message, action: command.action,
        cashChangeCents: difference(balances.cashCents, before.cashCents),
        reserveChangeCents: difference(balances.reserveCents, before.reserveCents),
        debtChangeCents: difference(balances.debtCents, before.debtCents),
        footballChangeCents: difference(balances.footballBudgetCents, before.footballBudgetCents),
        operationsChangeCents: difference(balances.operationsBudgetCents, before.operationsBudgetCents),
        salaryBudgetChangeCents: difference(balances.salaryBudgetCents, before.salaryBudgetCents),
        reserveBudgetChangeCents: difference(balances.reserveBudgetCents, before.reserveBudgetCents),
        ...reactions,
      };
      const withdrawn = command.action === 'reserve' && command.choice === 'withdraw';
      const borrowed = BigInt(summary.debtChangeCents ?? '0') > 0n;
      await this.events.recordDay(tx, saveId, gameDate, [{
        type: withdrawn ? 'finance.reserve-withdrawn' : `presidency.${command.action}`, title: action.title, message: action.message,
        ...(withdrawn || borrowed ? { priority: withdrawn ? 2 : 1 } : {}),
      }, ...(withdrawn ? [
        { type: 'board.reserve-withdrawn', title: 'Diretoria questiona o resgate',
          message: 'A mudança de finalidade da reserva reduziu a confiança da diretoria.', priority: 2 },
        { type: 'supporters.reserve-withdrawn', title: 'Torcida cobra o projeto anunciado',
          message: 'A torcida reagiu à retirada de recursos que esperava ver no projeto prometido.', priority: 1 },
      ] : [])]);
      await tx.presidentialDecision.create({ data: { ...key, revision, gameDate, fingerprint, summary: { ...summary } } });
      await tx.gameSave.update({ where: { id: saveId }, data: { revision } });
      return summary;
    }, { isolationLevel: 'ReadCommitted' });
  }

  private async apply({ tx, saveId, clubId, gameDate, requestId }: DecisionContext, command: PresidentialCommandDto) {
    if ((command.action === 'event') !== (command.eventId !== undefined)) throw invalidDecision();
    if (command.action !== 'budget' && command.allocations !== undefined) throw invalidDecision();
    if (command.action !== 'reserve' && (command.amountCents !== undefined || command.percentage !== undefined || command.purpose !== undefined)) {
      throw invalidDecision();
    }
    switch (command.action) {
      case 'budget': {
        if (command.choice !== 'allocate' || !command.allocations) throw invalidDecision();
        const { total, boardChange, debtChange } = await this.finance.allocateBudget(tx, saveId, clubId, gameDate, requestId, command.allocations);
        const credit = debtChange > 0n ? ' O excedente foi financiado com crédito.' : debtChange < 0n ? ' Parte do caixa amortizou a dívida.' : '';
        return { title: 'Revisão do orçamento', message: `${total}% do orçamento distribuído entre as categorias.${credit}`, fanChange: 0, boardChange };
      }
      case 'reserve': {
        if (!command.purpose || command.purpose.length > 80) throw invalidDecision();
        const amount = command.amountCents && /^[1-9]\d{0,11}$/.test(command.amountCents) ? BigInt(command.amountCents) : undefined;
        if (command.choice === 'withdraw' && amount !== undefined && command.percentage === undefined) {
          const objective = await this.finance.withdrawReserve(tx, saveId, clubId, gameDate, requestId, amount);
          return { title: 'Reserva resgatada para outro uso', message: `Parte da reserva para “${objective}” foi redirecionada para “${command.purpose}”.`,
            fanChange: -3, boardChange: -4 };
        }
        if (command.choice === 'fixed' && amount !== undefined && command.percentage === undefined) {
          await this.finance.configureReserve(tx, saveId, clubId, gameDate, command.purpose, { fixedCents: amount });
        } else if (command.choice === 'percentage' && command.amountCents === undefined && command.percentage !== undefined &&
          Number.isInteger(command.percentage) && command.percentage >= 1 && command.percentage <= 100) {
          await this.finance.configureReserve(tx, saveId, clubId, gameDate, command.purpose, { percentage: command.percentage });
        } else {
          throw invalidDecision();
        }
        return {
          title: 'Reserva mensal planejada', message: `Objetivo da reserva financeira: ${command.purpose}.`, fanChange: 0, boardChange: 0,
        };
      }
      case 'coach': {
        const candidate = coachCandidates.find(({ id }) => id === command.choice);
        if (!candidate) throw invalidDecision();
        await this.finance.spend(tx, saveId, clubId, gameDate, requestId, 'football', BigInt(candidate.feeCents), `Contratação de ${candidate.name}`);
        await this.club.appointCoach(tx, saveId, clubId, candidate);
        return {
          title: 'Novo comando técnico', message: `${candidate.name} assumiu o comando técnico do clube.`,
          fanChange: candidate.fanChange, boardChange: candidate.boardChange,
        };
      }
      case 'objective': {
        if (!['1', '2', '3'].includes(command.choice)) throw invalidDecision();
        const position = Number(command.choice);
        await this.competitions.setObjective(tx, saveId, clubId, position);
        return {
          title: 'Meta da temporada revisada', message: position === 1 ? 'O clube passou a mirar o título.' : `A meta passou a ser terminar entre os ${position} primeiros.`,
          fanChange: 0, boardChange: 0,
        };
      }
      case 'event': {
        const answer = await this.events.answer(tx, saveId, command.eventId!, command.choice);
        if (answer.costCents !== '0') {
          await this.finance.spend(tx, saveId, clubId, gameDate, requestId, 'operations', BigInt(answer.costCents), 'Encontro com a torcida');
        }
        return { title: 'Resposta à torcida', message: `${answer.label} foi a resposta registrada.`, fanChange: answer.fanChange, boardChange: answer.boardChange };
      }
    }
  }
}
