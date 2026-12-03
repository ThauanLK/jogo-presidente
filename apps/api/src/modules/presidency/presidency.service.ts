import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, dateKey, managedClub, SaveAccess } from '../../persistence/save-access';
import { ClubService, coachCandidates } from '../club/club.module';
import { AcademyService } from '../club/academy';
import { PlayerContracts } from '../club/player-contracts';
import { CompetitionsService } from '../competitions/competitions.module';
import { EventsService } from '../events/events.module';
import { FacilitiesService } from '../facilities/facilities.module';
import { FinanceService } from '../finance/application/finance.service';
import { CommercialService } from '../finance/application/commercial';
import { budgetCategories } from '../finance/domain/budget';
import { monthlyWage } from '../finance/domain/payroll';
import { MarketService } from '../market/market.module';
import { loanDurations, LoansService, type LoanDuration } from '../market/loans';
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
    private readonly market: MarketService,
    private readonly loans: LoansService,
    private readonly facilities: FacilitiesService,
    private readonly contracts: PlayerContracts,
    private readonly academy: AcademyService,
    private readonly commercial: CommercialService,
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
        candidates: coachCandidates.filter(({ name }) => name !== coach?.name)
          .map((candidate) => ({ ...candidate, monthlyWageCents: monthlyWage(BigInt(candidate.weeklyWageCents)).toString() })),
        history: records.map(({ summary, fingerprint }) => savedDecision(summary, fingerprint)),
        ...planning,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  execute(ownerId: string, saveId: string, requestId: string, command: PresidentialCommandDto): Promise<DecisionSummaryDto> {
    const eventId = command.eventId?.toLowerCase();
    const entityId = command.entityId?.toLowerCase();
    const purpose = command.purpose?.trim();
    const legacyFields = [command.expectedRevision, command.action, command.choice, command.amountCents, eventId];
    const allocations = command.allocations;
    const extended = allocations !== undefined || command.percentage !== undefined || purpose !== undefined || entityId !== undefined;
    const extension = [allocations && budgetCategories.map((category) => allocations[category]), command.percentage, purpose];
    if (entityId !== undefined) extension.push(entityId);
    if (command.terms) extension.push(JSON.stringify([command.terms.seasons, command.terms.monthlyWageCents, command.terms.signingBonusCents, command.terms.autoRenew]));
    const fingerprint = extended ? 'sha256:' + createHash('sha256').update(JSON.stringify([
      ...legacyFields, ...extension,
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
      const action = await this.apply({ tx, saveId, clubId, gameDate, requestId }, { ...command, eventId, entityId, purpose });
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
      const news = await this.stakeholders.decisionNews(tx, saveId, clubId, command.action, BigInt(summary.debtChangeCents ?? '0'));
      await this.events.recordDay(tx, saveId, gameDate, [...news, {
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
    if (command.terms && (command.action !== 'contract' || command.choice !== 'renew')) throw invalidDecision();
    if ((command.action === 'event') !== (command.eventId !== undefined)) throw invalidDecision();
    if (command.action !== 'budget' && command.allocations !== undefined) throw invalidDecision();
    if (!['market', 'facility', 'contract', 'academy'].includes(command.action) && command.entityId !== undefined) throw invalidDecision();
    if (command.action !== 'reserve' && (command.percentage !== undefined || command.purpose !== undefined ||
      (command.action !== 'market' && command.amountCents !== undefined))) {
      throw invalidDecision();
    }
    switch (command.action) {
      case 'contract': {
        if (!command.entityId || !['renew', 'enable-renewal', 'disable-renewal'].includes(command.choice)) throw invalidDecision();
        const message = await this.contracts.decide(tx, saveId, clubId, command.entityId, gameDate, command.choice, command.terms);
        if (command.terms && BigInt(command.terms.signingBonusCents) > 0n) {
          await this.finance.spend(tx, saveId, clubId, gameDate, requestId, 'football', BigInt(command.terms.signingBonusCents), 'Luvas de renovação contratual');
        }
        return { title: 'Contrato de atleta', message, fanChange: 0, boardChange: 0 };
      }
      case 'academy': {
        if (!command.entityId || command.choice !== 'promote') throw invalidDecision();
        const message = await this.academy.promote(tx, saveId, clubId, command.entityId, gameDate);
        return { title: 'Atleta promovido', message, fanChange: 0, boardChange: 0 };
      }
      case 'sponsor': {
        const message = await this.commercial.decideSponsor(tx, saveId, clubId, gameDate, command.choice);
        return { title: 'Decisão de patrocínio', message, fanChange: 0, boardChange: 0 };
      }
      case 'membership': {
        const message = await this.commercial.decideMembership(tx, saveId, clubId, command.choice);
        return { title: 'Plano de sócio-torcedor', message, fanChange: 0, boardChange: 0 };
      }
      case 'market': {
        const duration = loanDurations.find((days) => command.choice === `loan-${days}`) as LoanDuration | undefined;
        if (duration) {
          if (!command.entityId || command.amountCents !== undefined) throw invalidDecision();
          const message = await this.loans.start(tx, saveId, clubId, command.entityId, gameDate, duration, requestId);
          return { title: 'Empréstimo registrado', message, fanChange: 0, boardChange: 0 };
        }
        return this.manageMarket(tx, saveId, clubId, gameDate, command);
      }
      case 'facility': {
        if (!command.entityId || (command.choice !== 'expand' && !command.choice.startsWith('stage:'))) throw invalidDecision();
        const stageKey = command.choice === 'expand' ? undefined : command.choice.slice('stage:'.length);
        const message = await this.facilities.startProject(tx, saveId, clubId, command.entityId, gameDate, stageKey);
        return { title: 'Obra aprovada', message, fanChange: 0, boardChange: 0 };
      }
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

  private async manageMarket(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, { choice, entityId, amountCents }: PresidentialCommandDto) {
    const amount = amountCents && /^[1-9]\d{0,11}$/.test(amountCents) ? BigInt(amountCents) : null;
    const effect = { fanChange: 0, boardChange: 0 };
    if ((choice === 'delegate' && amount !== null || choice === 'disable-delegation' && amountCents === undefined) && !entityId) {
      await this.market.setDelegation(tx, saveId, clubId, amount);
      return { ...effect, title: 'Alçada do diretor atualizada', message: amount === null ? 'A presidência voltou a responder todas as propostas.' :
        'O diretor pode aceitar contrapropostas de compra dentro do limite definido, da janela e da verba disponível.' };
    }
    if (!entityId) throw invalidDecision();
    if (choice === 'scout' && amountCents === undefined) {
      return { ...effect, title: 'Observação solicitada', message: await this.market.scout(tx, saveId, clubId, entityId, gameDate) };
    }
    if ((choice === 'buy' || choice === 'sell') && amount !== null) {
      return { ...effect, title: 'Proposta de transferência', message: await this.market.propose(tx, saveId, clubId, gameDate, entityId, choice, amount) };
    }
    if ((choice === 'accept' || choice === 'decline') && amountCents === undefined) {
      return { ...effect, title: 'Resposta à contraproposta', message: await this.market.resolve(tx, saveId, clubId, entityId, gameDate, choice === 'accept') };
    }
    throw invalidDecision();
  }
}
