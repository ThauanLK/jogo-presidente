import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import { addDays } from '../competitions/league';
import type { EventsService } from '../events/events.module';

export function yearEnd(date: Date, followingYears = 0) {
  return new Date(Date.UTC(date.getUTCFullYear() + followingYears, 11, 31));
}

export function startPlayerContract(tx: Prisma.TransactionClient, data: {
  saveId: string; playerId: string; clubId: string; startsOn: Date; endsOn: Date; weeklyWageCents: bigint; autoRenew: boolean;
}) {
  return tx.playerContract.create({ data });
}

@Injectable()
export class PlayerContracts {
  async decide(tx: Prisma.TransactionClient, saveId: string, clubId: string, playerId: string, gameDate: Date, choice: string) {
    const contract = await tx.playerContract.findFirst({
      where: { saveId, clubId, playerId, closedOn: null }, include: { player: { select: { name: true } } },
    });
    if (!contract || contract.endsOn < gameDate) throw apiError(422, 'CONTRACT_UNAVAILABLE', 'Este atleta não tem contrato vigente com o clube.');
    if (choice === 'renew') {
      if (contract.endsOn > addDays(gameDate, 60)) throw apiError(422, 'CONTRACT_TOO_EARLY', 'A renovação abre nos 60 dias anteriores ao vencimento.');
      const next = await this.renew(tx, contract, gameDate);
      return `Contrato de ${contract.player.name} renovado até ${dateKey(next.endsOn).split('-').reverse().join('/')}.`;
    }
    const autoRenew = choice === 'enable-renewal';
    await tx.playerContract.update({ where: { id: contract.id }, data: { autoRenew } });
    return autoRenew ? `Renovação automática de ${contract.player.name} ativada.` : `Renovação automática de ${contract.player.name} desativada.`;
  }

  private async renew(tx: Prisma.TransactionClient, contract: {
    id: string; saveId: string; playerId: string; clubId: string; endsOn: Date; weeklyWageCents: bigint; autoRenew: boolean;
  }, gameDate: Date) {
    await tx.playerContract.update({ where: { id: contract.id }, data: { closedOn: gameDate, endReason: 'renewed' } });
    return startPlayerContract(tx, {
      saveId: contract.saveId, playerId: contract.playerId, clubId: contract.clubId, weeklyWageCents: contract.weeklyWageCents,
      startsOn: gameDate, endsOn: yearEnd(contract.endsOn, 1), autoRenew: contract.autoRenew,
    });
  }

  async processDay(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date): Promise<Parameters<EventsService['recordDay']>[3]> {
    const ended = await tx.playerContract.findMany({
      where: { saveId, closedOn: null, endsOn: { lt: gameDate } }, include: { player: { select: { name: true } } },
      orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
    });
    const notes: Parameters<EventsService['recordDay']>[3] = [];
    for (const contract of ended) {
      if (contract.autoRenew) {
        await this.renew(tx, contract, gameDate);
      } else {
        await tx.playerContract.update({ where: { id: contract.id }, data: { closedOn: gameDate, endReason: 'expired' } });
        await tx.person.update({ where: { saveId_id: { saveId, id: contract.playerId } }, data: { active: false } });
      }
      if (contract.clubId === clubId) {
        notes.push({ type: 'contracts.' + (contract.autoRenew ? 'renewed' : 'expired'),
          title: contract.autoRenew ? 'Contrato renovado' : 'Atleta sem vínculo',
          message: contract.autoRenew ? `${contract.player.name} teve o contrato renovado por mais uma temporada.`
            : `${contract.player.name} deixou o elenco após o vencimento do contrato.` });
      }
    }
    return notes;
  }
}
