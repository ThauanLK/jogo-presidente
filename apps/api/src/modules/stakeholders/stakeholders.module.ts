import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import type { EventsService } from '../events/events.module';

type News = Parameters<EventsService['recordDay']>[3];

@Injectable()
export class StakeholdersService {
  constructor(private readonly db: PrismaService) {}

  async ratings(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const rows = await db.stakeholderStanding.findMany({ where: { saveId, clubId, group: { in: ['Torcida', 'Conselho'] } } });
    return { fanSupport: rows.find(({ group }) => group === 'Torcida')?.rating ?? 0,
      boardConfidence: rows.find(({ group }) => group === 'Conselho')?.rating ?? 0 };
  }

  async react(db: Prisma.TransactionClient, saveId: string, clubId: string, fans: number, board: number) {
    const before = await this.ratings(db, saveId, clubId);
    const changes = [
      { group: 'Torcida', delta: fans, before: before.fanSupport },
      { group: 'Conselho', delta: board, before: before.boardConfidence },
    ];
    const [fanChange, boardChange] = await Promise.all(changes.map(async ({ group, delta, before }) => {
      const rating = Math.min(100, Math.max(0, before + delta));
      if (rating !== before) await db.stakeholderStanding.upsert({
        where: { saveId_clubId_group: { saveId, clubId, group } },
        update: { rating }, create: { saveId, clubId, group, rating },
      });
      return rating - before;
    }));
    return { fanChange, boardChange };
  }

  private async reputation(tx: Prisma.TransactionClient, saveId: string, clubId: string, group: 'Imprensa' | 'Patrocinadores', delta: number) {
    const key = { saveId, clubId, group };
    const standing = await tx.stakeholderStanding.findUnique({ where: { saveId_clubId_group: key }, select: { rating: true } });
    const rating = Math.min(100, Math.max(0, (standing?.rating ?? 50) + delta));
    await tx.stakeholderStanding.upsert({ where: { saveId_clubId_group: key }, create: { ...key, rating }, update: { rating } });
  }

  async matchdayNews(tx: Prisma.TransactionClient, saveId: string, clubId: string, margin: number, phase?: string): Promise<News> {
    if (margin === 0) return [{ type: 'press.draw', title: 'Imprensa divide avaliações',
      message: 'O empate gerou leituras diferentes sobre o desempenho da equipe.' }];
    const win = margin > 0;
    const emphatic = Math.abs(margin) >= 3;
    await this.reputation(tx, saveId, clubId, 'Imprensa', Math.sign(margin) * (emphatic ? 4 : 2));
    const notes: News = [win ? { type: 'press.win', title: emphatic ? 'Goleada ganha destaque' : 'Imprensa elogia o resultado',
      message: phase ? 'A classificação no mata-mata repercutiu nos veículos esportivos.' : 'A vitória repercutiu positivamente na cobertura da rodada.' }
      : { type: 'press.loss', title: emphatic ? 'Derrota amplia a pressão da imprensa' : 'Imprensa cobra reação',
        message: phase ? 'A eliminação colocou o desempenho da equipe em discussão.' : 'A cobertura da rodada cobrou uma resposta após a derrota.' }];
    if (phase || emphatic) {
      await this.reputation(tx, saveId, clubId, 'Patrocinadores', win ? 3 : -2);
      notes.push({ type: 'sponsors.performance', title: win ? 'Patrocinadores comemoram a exposição' : 'Patrocinadores discutem o desempenho',
        message: 'A repercussão esportiva alterou a relação comercial do clube.' });
    }
    return notes;
  }

  async financialNews(tx: Prisma.TransactionClient, saveId: string, clubId: string, cash: bigint, payroll: bigint): Promise<News> {
    if (payroll <= 0n || cash >= payroll * 2n) return [];
    await this.reputation(tx, saveId, clubId, 'Patrocinadores', -3);
    return [{ type: 'sponsors.cash-pressure', title: 'Patrocinadores acompanham o aperto de caixa',
      message: 'O caixa livre caiu abaixo de duas folhas mensais. A confiança comercial do clube recuou.' }];
  }

  async decisionNews(tx: Prisma.TransactionClient, saveId: string, clubId: string, action: string, debtChange: bigint): Promise<News> {
    if (action === 'academy') {
      await this.reputation(tx, saveId, clubId, 'Imprensa', 2);
      return [{ type: 'press.academy', title: 'Prata da casa repercute',
        message: 'A promoção de um atleta da base melhorou a percepção da imprensa.' }];
    }
    if (debtChange >= 30_000_000n) {
      await this.reputation(tx, saveId, clubId, 'Patrocinadores', -4);
      return [{ type: 'sponsors.new-debt', title: 'Patrocinadores reavaliam o risco',
        message: 'O novo crédito aumentou a exposição financeira e reduziu a confiança dos parceiros.' }];
    }
    return [];
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const standings = await this.db.stakeholderStanding.findMany({ where: { saveId, clubId }, orderBy: { group: 'asc' } });
    return standings.map(({ id, group, rating }) => ({
      id, label: group, detail: 'Relacionamento com o clube', value: String(rating), valueKind: 'score',
    }));
  }
}

@Module({ providers: [StakeholdersService], exports: [StakeholdersService] })
export class StakeholdersModule {}
