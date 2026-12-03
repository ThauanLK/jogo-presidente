import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import { academyRole } from '../club/academy';
import type { FixtureDto } from '../competitions/competitions.dto';
import { addDays } from '../competitions/league';
import type { EventsService } from '../events/events.module';
import { FinanceService } from '../finance/application/finance.service';
import { transferWindow } from './transfer-window';

export const loanDurations = [30, 180, 365] as const;
export type LoanDuration = typeof loanDurations[number];

export function loanReturnDate(date: Date, duration: LoanDuration) {
  if (duration === 365) return new Date(Date.UTC(date.getUTCFullYear() + 1, 0, 1));
  const month = date.getUTCMonth() + (duration === 30 ? 1 : 6);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(date.getUTCFullYear(), month, Math.min(date.getUTCDate(), lastDay)));
}

export function loanFee(value: bigint, duration: LoanDuration) {
  // A taxa total é de 5% da avaliação por período de 30 dias.
  return value * BigInt(duration === 365 ? 12 : duration / 30) / 20n || 1n;
}

@Injectable()
export class LoansService {
  constructor(private readonly finance: FinanceService) {}

  async start(tx: Prisma.TransactionClient, saveId: string, clubId: string, playerId: string, gameDate: Date, duration: LoanDuration, requestId: string) {
    if (!transferWindow(gameDate).open) throw apiError(422, 'TRANSFER_WINDOW_CLOSED', 'Empréstimos são inscritos durante a janela de transferências.');
    const player = await tx.person.findFirst({
      where: { saveId, id: playerId, active: true, position: { not: null }, role: { not: academyRole } },
      include: { contracts: { where: { closedOn: null }, take: 1 }, loans: { where: { returnedOn: null }, take: 1 } },
    });
    if (!player?.marketValueCents) throw apiError(404, 'PLAYER_NOT_FOUND', 'Jogador indisponível para empréstimo.');
    if (player.loans.length || await tx.transferOffer.count({
      where: { saveId, playerId, OR: [{ status: 'agreed' }, { status: 'countered', expiresOn: { gte: gameDate } }] },
    })) {
      throw apiError(409, 'LOAN_PLAYER_BUSY', 'O atleta já está emprestado ou tem uma negociação em andamento.');
    }
    const contract = player.contracts[0];
    const returnsOn = loanReturnDate(gameDate, duration);
    if (!contract || contract.clubId !== player.clubId || returnsOn > addDays(contract.endsOn, 1)) {
      throw apiError(422, 'LOAN_OUTSIDE_CONTRACT', 'O empréstimo precisa terminar até o fim do vínculo atual.');
    }

    const outgoing = player.clubId === clubId;
    if (!outgoing && !await tx.scoutingReport.count({ where: { saveId, clubId, playerId, observedOn: { not: null } } })) {
      throw apiError(422, 'SCOUTING_REQUIRED', 'Aguarde o relatório antes de contratar por empréstimo.');
    }
    const receiver = outgoing ? await tx.club.findFirst({
      where: { saveId, id: { not: clubId }, international: false }, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true },
    }) : { id: clubId };
    if (!receiver) throw apiError(422, 'NO_LOAN_COUNTERPARTY', 'Nenhum outro clube pode receber este atleta.');
    const fee = loanFee(player.marketValueCents, duration);
    const description = `Empréstimo de ${player.name}`;
    if (outgoing) await tx.ledgerEntry.create({ data: { saveId, clubId, gameDate, source: `decision:${requestId}`, description, amountCents: fee } });
    else await this.finance.spend(tx, saveId, clubId, gameDate, requestId, 'football', fee, description);

    await tx.playerLoan.create({ data: {
      saveId, playerId, contractId: contract.id, originId: player.clubId, destinationId: receiver.id, startsOn: gameDate, returnsOn, feeCents: fee,
    } });
    await tx.person.update({ where: { saveId_id: { saveId, id: playerId } }, data: { clubId: receiver.id } });
    return `${player.name} foi emprestado ao ${receiver.id === clubId ? "seu clube" : "clube de destino"}. O retorno está marcado para ${dateKey(returnsOn).split('-').reverse().join('/')}.`;
  }

  async processDay(tx: Prisma.TransactionClient, saveId: string, gameDate: Date): Promise<Parameters<EventsService['recordDay']>[3]> {
    const due = await tx.playerLoan.findMany({
      where: { saveId, returnedOn: null, returnsOn: { lte: gameDate } },
      include: { player: { select: { name: true } }, origin: { select: { name: true } } },
      orderBy: [{ returnsOn: 'asc' }, { id: 'asc' }],
    });
    const notes: Parameters<EventsService['recordDay']>[3] = [];
    for (const loan of due) {
      await tx.person.update({ where: { saveId_id: { saveId, id: loan.playerId } }, data: { clubId: loan.originId } });
      await tx.playerLoan.update({ where: { id: loan.id }, data: { returnedOn: gameDate } });
      notes.push({ type: 'market.loan-returned', title: 'Empréstimo encerrado', message: `${loan.player.name} voltou ao ${loan.origin.name}. As estatísticas estão no Mercado.` });
    }
    return notes;
  }

  async recordMatches(tx: Prisma.TransactionClient, saveId: string, gameDate: Date, fixtures: FixtureDto[]) {
    if (fixtures.length === 0) return;
    const clubs = [...new Set(fixtures.flatMap(({ home, away }) => [home.id, away.id]))];
    const active = await tx.playerLoan.findMany({
      where: { saveId, returnedOn: null, startsOn: { lt: gameDate }, destinationId: { in: clubs } },
      include: { player: { select: { skill: true } } },
    });
    for (const loan of active) {
      let appearances = 0, wins = 0, draws = 0, rating = 0;
      for (const { home, away, score } of fixtures) {
        if (!score || (home.id !== loan.destinationId && away.id !== loan.destinationId)) continue;
        const margin = (score.homeGoals - score.awayGoals) * (home.id === loan.destinationId ? 1 : -1);
        const win = score.shootoutWinnerId ? score.shootoutWinnerId === loan.destinationId : margin > 0;
        const draw = !score.shootoutWinnerId && margin === 0;
        appearances++;
        wins += Number(win);
        draws += Number(draw);
        rating += Math.max(10, Math.min(100, Math.round(38 + loan.player.skill / 2 + (win ? 5 : draw ? 0 : -5))));
      }
      await tx.playerLoan.update({ where: { id: loan.id }, data: {
        appearances: { increment: appearances }, wins: { increment: wins }, draws: { increment: draws }, ratingTotal: { increment: rating },
      } });
    }
  }
}
