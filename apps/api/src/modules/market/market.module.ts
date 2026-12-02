import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma, TransferOffer } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { dateKey } from '../../persistence/save-access';
import { ClubModule, ClubService } from '../club/club.module';
import { addDays } from '../competitions/league';
import type { EventsService } from '../events/events.module';
import { FinanceService } from '../finance/application/finance.service';
import { monthlyWage } from '../finance/domain/payroll';
import { FinanceModule } from '../finance/finance.module';
import type { MarketDto, TransferStatus } from './market.dto';
import { transferWindow } from './transfer-window';

type Notes = Parameters<EventsService['recordDay']>[3];
const openStatuses = ['countered', 'agreed'];

function requireOpenWindow(date: Date) {
  const { closesOn } = transferWindow(date);
  if (!closesOn) throw apiError(422, 'TRANSFER_WINDOW_CLOSED', 'A janela de transferências está fechada.');
  return closesOn;
}

@Injectable()
export class MarketService {
  constructor(private readonly db: PrismaService, private readonly finance: FinanceService, private readonly club: ClubService) {}

  async view(tx: Prisma.TransactionClient, saveId: string, clubId: string, date: Date, revision: number): Promise<MarketDto> {
    const where = { saveId, clubId };
    const [players, reports, active, history, delegation, funding] = await Promise.all([
      tx.person.findMany({ where: { saveId, active: true, position: { not: null } }, include: { club: { select: { name: true } } }, orderBy: { name: 'asc' } }),
      tx.scoutingReport.findMany({ where }),
      tx.transferOffer.findMany({ where: { ...where, status: { in: openStatuses } }, include: { player: true, counterparty: true }, orderBy: [{ createdOn: 'desc' }, { id: 'asc' }] }),
      tx.transferOffer.findMany({ where: { ...where, status: { notIn: openStatuses } }, include: { player: true, counterparty: true }, orderBy: [{ createdOn: 'desc' }, { id: 'asc' }], take: 20 }),
      tx.delegationPolicy.findUnique({ where: { saveId_clubId: where } }),
      this.finance.transferFunding(tx, saveId, clubId),
    ]);
    const byPlayer = new Map(reports.map((report) => [report.playerId, report]));
    const negotiating = new Set(active.map(({ playerId }) => playerId));
    const window = transferWindow(date);
    const delegatedLimit = delegation?.maxFeeCents ?? 0n;
    return {
      revision, windowOpen: window.open, closesOn: window.closesOn ? dateKey(window.closesOn) : null,
      nextOpening: window.nextOpening ? dateKey(window.nextOpening) : null,
      delegatedLimitCents: delegatedLimit.toString(), transferBudgetCents: funding.budget.toString(),
      purchaseLimitCents: funding.purchaseLimit.toString(),
      effectiveDelegatedLimitCents: (delegatedLimit < funding.purchaseLimit ? delegatedLimit : funding.purchaseLimit).toString(),
      players: players.map((player) => {
        const report = byPlayer.get(player.id);
        const ownPlayer = player.clubId === clubId;
        const known = ownPlayer || Boolean(report?.observedOn);
        return {
          id: player.id, name: player.name, clubName: player.club.name, position: player.position!, ownPlayer, inNegotiation: negotiating.has(player.id),
          scouting: known ? 'ready' : report ? 'pending' : 'unseen', readyOn: report?.readyOn ? dateKey(report.readyOn) : null,
          skill: known ? player.skill : null, marketValueCents: known ? player.marketValueCents!.toString() : null,
          weeklyWageCents: known ? player.weeklyWageCents.toString() : null,
          monthlyWageCents: known ? monthlyWage(player.weeklyWageCents).toString() : null,
        };
      }),
      offers: [...active, ...history].map(({ id, player, counterparty, direction, status, proposedCents, priceCents, expiresOn, effectiveOn }) => ({
        id, playerName: player.name, counterparty: counterparty.name, direction: direction as 'buy' | 'sell', status: status as TransferStatus,
        proposedCents: proposedCents.toString(), priceCents: priceCents.toString(), expiresOn: dateKey(expiresOn),
        effectiveOn: effectiveOn ? dateKey(effectiveOn) : null,
      })),
    };
  }

  async scout(tx: Prisma.TransactionClient, saveId: string, clubId: string, playerId: string, gameDate: Date) {
    const player = await tx.person.findFirst({ where: { saveId, id: playerId, clubId: { not: clubId }, active: true, position: { not: null } } });
    if (!player) throw apiError(404, 'PLAYER_NOT_FOUND', 'Jogador de outro clube não encontrado neste save.');
    const key = { saveId, clubId, playerId };
    if (await tx.scoutingReport.findUnique({ where: { saveId_clubId_playerId: key } })) {
      throw apiError(409, 'SCOUTING_ALREADY_REQUESTED', 'Este jogador já tem uma observação registrada.');
    }
    const readyOn = addDays(gameDate, 2);
    const report = await tx.scoutingReport.create({ data: { ...key, playerName: player.name, notes: 'Observação em andamento.', readyOn } });
    await tx.scheduledItem.create({ data: { saveId, source: `scouting:${report.id}`, kind: 'Observação', title: 'Entrega de relatório', dueDate: readyOn } });
    return `O relatório de ${player.name} estará disponível em dois dias de jogo.`;
  }

  async setDelegation(tx: Prisma.TransactionClient, saveId: string, clubId: string, amount: bigint | null) {
    if (amount === null) {
      await tx.delegationPolicy.deleteMany({ where: { saveId, clubId } });
    } else {
      const { budget } = await this.finance.transferFunding(tx, saveId, clubId);
      if (amount > budget) throw apiError(422, 'TRANSFER_BUDGET_EXCEEDED', 'A alçada deve caber na verba de Transferências disponível em Finanças.');
      await tx.delegationPolicy.upsert({ where: { saveId_clubId: { saveId, clubId } },
        create: { saveId, clubId, maxFeeCents: amount }, update: { maxFeeCents: amount } });
    }
  }

  async propose(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, playerId: string, direction: 'buy' | 'sell', amount: bigint) {
    const closesOn = requireOpenWindow(gameDate);
    const player = await tx.person.findFirst({ where: { saveId, id: playerId, active: true, position: { not: null } } });
    if (!player?.marketValueCents || (direction === 'sell') !== (player.clubId === clubId)) {
      throw apiError(404, 'PLAYER_NOT_FOUND', 'Jogador indisponível para esta negociação.');
    }
    if (await tx.transferOffer.findFirst({ where: { saveId, playerId, status: { in: openStatuses } } })) {
      throw apiError(409, 'TRANSFER_ALREADY_OPEN', 'O jogador já tem uma negociação em andamento.');
    }
    if (direction === 'buy') {
      const report = await tx.scoutingReport.findUnique({ where: { saveId_clubId_playerId: { saveId, clubId, playerId } } });
      if (!report?.observedOn) throw apiError(422, 'SCOUTING_REQUIRED', 'Aguarde o relatório antes de fazer uma proposta de compra.');
      const { budget, purchaseLimit } = await this.finance.transferFunding(tx, saveId, clubId);
      if (amount > budget) throw apiError(422, 'TRANSFER_BUDGET_EXCEEDED', 'A proposta ultrapassa a verba de Transferências disponível em Finanças.');
      if (amount > purchaseLimit) throw apiError(422, 'INSUFFICIENT_FUNDS', 'O caixa livre de compromissos é insuficiente para a proposta.');
    }
    const buyer = direction === 'sell' ? await tx.club.findFirst({ where: { saveId, id: { not: clubId } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] }) : null;
    if (direction === 'sell' && !buyer) throw apiError(422, 'NO_TRANSFER_COUNTERPARTY', 'Nenhum outro clube pode negociar neste save.');
    const counterpartyId = buyer?.id ?? player.clubId;
    const fair = direction === 'buy' ? player.marketValueCents : (player.marketValueCents * 9n / 10n || 1n);
    const accepted = direction === 'buy' ? amount >= fair : amount <= fair;
    const negotiable = direction === 'buy' ? amount * 100n >= fair * 70n : amount * 100n <= fair * 130n;
    const expires = addDays(gameDate, 3);
    const offer = await tx.transferOffer.create({ data: {
      saveId, clubId, playerId, counterpartyId, direction, status: accepted || negotiable ? 'countered' : 'rejected',
      proposedCents: amount, priceCents: !accepted && negotiable ? fair : amount, createdOn: gameDate, expiresOn: expires < closesOn ? expires : closesOn,
    } });
    if (accepted) await this.agree(tx, offer, gameDate, player.name);
    const response = accepted ? 'foi aceita e a transferência foi agendada' : negotiable ? 'recebeu uma contraproposta' : 'foi recusada';
    return `A proposta por ${player.name} ${response}.`;
  }

  async resolve(tx: Prisma.TransactionClient, saveId: string, clubId: string, offerId: string, gameDate: Date, accept: boolean) {
    const offer = await tx.transferOffer.findFirst({ where: { saveId, clubId, id: offerId }, include: { player: true } });
    if (!offer) throw apiError(404, 'TRANSFER_NOT_FOUND', 'Proposta não encontrada neste save.');
    if (offer.status !== 'countered' || gameDate > offer.expiresOn) throw apiError(409, 'TRANSFER_UNAVAILABLE', 'A contraproposta já foi resolvida ou venceu.');
    if (accept) {
      requireOpenWindow(gameDate);
      await this.agree(tx, offer, gameDate, offer.player.name);
      return `A transferência de ${offer.player.name} foi agendada para o próximo dia do jogo.`;
    }
    await tx.transferOffer.update({ where: { id: offer.id }, data: { status: 'withdrawn' } });
    return `A contraproposta por ${offer.player.name} foi recusada.`;
  }

  private async agree(tx: Prisma.TransactionClient, offer: TransferOffer, gameDate: Date, name: string) {
    const { id, clubId, saveId, direction, priceCents } = offer;
    const effectiveOn = addDays(gameDate, 1);
    const source = `transfer:${id}`;
    await this.finance.commit(tx, {
      saveId, clubId, source, description: `${direction === 'buy' ? 'Compra' : 'Venda'} de ${name}`,
      amountCents: direction === 'buy' ? -priceCents : priceCents, dueDate: effectiveOn,
    }, 'football');
    await tx.transferOffer.update({ where: { id }, data: { status: 'agreed', effectiveOn } });
    await tx.scheduledItem.create({ data: { saveId, source, kind: 'Transferência', title: 'Conclusão de transferência', dueDate: effectiveOn } });
  }

  async processDay(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date): Promise<Notes> {
    const notes: Notes = [];
    const ready = await tx.scoutingReport.findMany({
      where: { saveId, clubId, observedOn: null, readyOn: { lte: gameDate } }, include: { player: true },
      orderBy: [{ readyOn: 'asc' }, { id: 'asc' }],
    });
    for (const report of ready) {
      const { player } = report;
      if (!player) continue;
      await tx.scoutingReport.update({ where: { id: report.id }, data: { observedOn: gameDate, notes: `${player.position} com força ${player.skill}/100.` } });
      notes.push({ type: 'market.scouted', title: 'Relatório de observação entregue', message: `O relatório de ${player.name} está disponível no Mercado.` });
    }
    const deals = await tx.transferOffer.findMany({
      where: { saveId, clubId, status: 'agreed', effectiveOn: { lte: gameDate } }, include: { player: true },
      orderBy: [{ effectiveOn: 'asc' }, { id: 'asc' }],
    });
    for (const deal of deals) {
      const buy = deal.direction === 'buy';
      await this.club.transferPlayer(tx, saveId, deal.playerId, buy ? deal.counterpartyId : clubId, buy ? clubId : deal.counterpartyId);
      await tx.transferOffer.update({ where: { id: deal.id }, data: { status: 'completed' } });
      notes.push({ type: 'market.completed', title: buy ? 'Jogador contratado' : 'Venda concluída',
        message: `${deal.player.name} ${buy ? 'foi inscrito no elenco' : 'foi transferido ao comprador'}. O valor foi lançado em Finanças.`, priority: 1 });
    }
    const expired = await tx.transferOffer.updateMany({ where: { saveId, clubId, status: 'countered', expiresOn: { lt: gameDate } }, data: { status: 'expired' } });
    if (expired.count) notes.push({ type: 'market.expired', title: 'Prazo de contraproposta encerrado', message: 'Há contrapropostas vencidas no histórico do Mercado.' });

    const policy = await tx.delegationPolicy.findUnique({ where: { saveId_clubId: { saveId, clubId } } });
    if (!policy || !transferWindow(gameDate).open) return notes;
    const delegated = await tx.transferOffer.findMany({
      where: { saveId, clubId, direction: 'buy', status: 'countered', priceCents: { lte: policy.maxFeeCents }, expiresOn: { gte: gameDate } },
      include: { player: true }, orderBy: [{ expiresOn: 'asc' }, { createdOn: 'asc' }, { id: 'asc' }],
    });
    for (const offer of delegated) {
      if (!await this.finance.canCommit(tx, saveId, clubId, 'football', offer.priceCents)) continue;
      await this.agree(tx, offer, gameDate, offer.player.name);
      notes.push({ type: 'market.delegated', title: 'Diretor aceitou uma contraproposta',
        message: `A compra de ${offer.player.name} foi aprovada dentro da alçada e agendada para o próximo dia.`, priority: 1 });
    }
    return notes;
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const reports = await this.db.scoutingReport.findMany({ where: { saveId, clubId }, orderBy: { playerName: 'asc' } });
    return reports.map(({ id, playerName, notes }) => ({ id, label: playerName, detail: notes }));
  }
}

@Module({ imports: [ClubModule, FinanceModule], providers: [MarketService], exports: [MarketService] })
export class MarketModule {}
