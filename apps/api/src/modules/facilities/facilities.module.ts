import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { dateKey } from '../../persistence/save-access';
import { academyFacilityKind } from '../club/academy';
import { addDays } from '../competitions/league';
import type { EventsService } from '../events/events.module';
import { FinanceService } from '../finance/application/finance.service';
import { FinanceModule } from '../finance/finance.module';
import type { FacilitiesManagementDto } from './facilities.dto';
import { stadiumPlan, stadiumProjectDurationDays, stadiumSeatsPerLevel, stadiumStage, stadiumStageCount, stadiumStageTitle } from './stadium-plan';

const stadiumKind = 'Estádio';
const trainingKind = 'Centro de treinamento profissional';

function stadiumCost(level: number) {
  return 14_000_000n + BigInt(level) * 4_000_000n;
}

function projectQuote({ kind, level }: { kind: string; level: number }) {
  if (kind === stadiumKind) return { targetLevel: level + 1, costCents: stadiumCost(level).toString(), durationDays: stadiumProjectDurationDays,
    effect: `+${stadiumSeatsPerLevel.toLocaleString('pt-BR')} lugares no estádio, com potencial de maior bilheteria.` };
  if (kind === trainingKind) return { targetLevel: level + 1, costCents: (12_000_000n + BigInt(level) * 4_000_000n).toString(),
    durationDays: 5, effect: '+2 pontos na força da equipe usada na simulação.' };
  if (kind === academyFacilityKind && level < 4) return { targetLevel: level + 1,
    costCents: (5_000_000n + BigInt(level) * 1_500_000n).toString(), durationDays: 6,
    effect: level < 3 ? '+1 ponto de técnica e físico por mês e +1 atleta por captação.'
      : '+1 ponto de técnica e físico por mês.' };
  return null;
}

@Injectable()
export class FacilitiesService {
  constructor(private readonly db: PrismaService, private readonly finance: FinanceService) {}

  async view(tx: Prisma.TransactionClient, saveId: string, clubId: string, revision: number): Promise<FacilitiesManagementDto> {
    const where = { saveId, facility: { clubId } };
    const [facilities, active, history] = await Promise.all([
      tx.facility.findMany({ where: { saveId, clubId }, orderBy: { kind: 'asc' } }),
      tx.capitalProject.findMany({ where: { ...where, completedOn: null }, include: { facility: true }, orderBy: { dueDate: 'asc' } }),
      tx.capitalProject.findMany({ where: { ...where, completedOn: { not: null } }, include: { facility: true }, orderBy: { completedOn: 'desc' }, take: 20 }),
    ]);
    const stadium = facilities.find(({ kind }) => kind === stadiumKind);
    const currentStages = stadium ? await tx.capitalProject.findMany({
      where: { saveId, facilityId: stadium.id, targetLevel: stadium.level + 1, stageKey: { not: null } },
    }) : [];
    const stadiumBundle = active.find(({ facilityId, stageKey }) => facilityId === stadium?.id && stageKey === null);
    const pending = new Set(active.filter(({ stageKey }) => stageKey === null).map(({ facilityId }) => facilityId));
    return {
      revision,
      facilities: facilities.map(({ id, name, kind, level }) => ({
        id, name, kind, level,
        quote: pending.has(id) || (id === stadium?.id && currentStages.length > 0) ? null : projectQuote({ kind, level }),
        stadiumPlan: id === stadium?.id ? stadiumPlan(level, stadiumCost(level), stadiumBundle ? [stadiumBundle] : currentStages) : null,
      })),
      projects: [...active, ...history].map(({ id, facility, facilityId, stageKey, targetLevel, dueDate, costCents, completedOn }) => ({
        id, facilityId, facilityName: facility.name, targetLevel, costCents: costCents.toString(),
        stageName: stageKey ? stadiumStageTitle(stageKey) ?? stageKey : null,
        dueDate: dateKey(dueDate), completedOn: completedOn ? dateKey(completedOn) : null,
      })),
    };
  }

  async startProject(tx: Prisma.TransactionClient, saveId: string, clubId: string, facilityId: string, gameDate: Date, stageKey?: string) {
    const facility = await tx.facility.findFirst({ where: { saveId, clubId, id: facilityId } });
    if (!facility) throw apiError(404, 'FACILITY_NOT_FOUND', 'Instalação não encontrada neste clube.');
    const stage = stageKey !== undefined && facility.kind === stadiumKind ? stadiumStage(stageKey, stadiumCost(facility.level)) : undefined;
    const quote = stageKey === undefined ? projectQuote(facility) : stage;
    if (!quote) throw apiError(422, 'PROJECT_UNAVAILABLE', 'A instalação não oferece a obra solicitada.');
    const targetLevel = facility.level + 1;
    const conflict = await tx.capitalProject.findFirst({
      where: {
        saveId, facilityId,
        OR: stage ? [{ stageKey: null, completedOn: null }, { targetLevel, stageKey: stage.key }]
          : [{ completedOn: null }, { targetLevel, stageKey: { not: null } }],
      },
    });
    if (conflict) {
      throw apiError(409, 'PROJECT_ALREADY_OPEN', stage && conflict.stageKey === stage.key
        ? 'Esta etapa já foi aprovada para a ampliação atual.' : 'Já existe uma obra aprovada que inclui esta etapa ou instalação.');
    }
    const dueDate = addDays(gameDate, quote.durationDays);
    const costCents = BigInt(quote.costCents);
    const project = await tx.capitalProject.create({ data: {
      saveId, facilityId, targetLevel, costCents, startedOn: gameDate, dueDate,
      ...(stage && { stageKey: stage.key, addedSeats: stage.addedSeats }),
    } });
    const source = `work:${project.id}`;
    const description = stage ? `Obra em ${facility.name} · ${stage.title}` : `Obra em ${facility.name}`;
    await this.finance.commit(tx, { saveId, clubId, source, description, amountCents: -costCents, dueDate }, 'operations');
    await tx.scheduledItem.create({ data: {
      saveId, source, kind: 'Obra', title: stage ? `Entrega da etapa · ${stage.title}` : 'Entrega de ampliação', dueDate,
    } });
    return stage ? `${facility.name} · ${stage.title} tem entrega prevista em ${quote.durationDays} dias de jogo.`
      : `${facility.name} será ampliado para o nível ${targetLevel} em ${quote.durationDays} dias de jogo.`;
  }

  async processDay(tx: Prisma.TransactionClient, saveId: string, gameDate: Date): Promise<Parameters<EventsService['recordDay']>[3]> {
    const projects = await tx.capitalProject.findMany({
      where: { saveId, completedOn: null, dueDate: { lte: gameDate } }, include: { facility: true },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });
    const notes: Parameters<EventsService['recordDay']>[3] = [];
    for (const { id, facility, stageKey, targetLevel } of projects) {
      await tx.capitalProject.update({ where: { id }, data: { completedOn: gameDate } });
      const levelComplete = stageKey === null || await tx.capitalProject.count({
        where: { saveId, facilityId: facility.id, targetLevel, stageKey: { not: null }, completedOn: { not: null } },
      }) === stadiumStageCount;
      if (levelComplete) {
        await tx.facility.update({ where: { saveId_id: { saveId, id: facility.id } }, data: { level: targetLevel } });
      }
      const delivery = stageKey ? `${facility.name} · ${stadiumStageTitle(stageKey) ?? stageKey} entregue.` : '';
      const progress = levelComplete ? `${facility.name} chegou ao nível ${targetLevel}.` : '';
      notes.push({ type: 'facility.completed', title: 'Obra entregue',
        message: [delivery, progress, 'O pagamento foi lançado em Finanças.'].filter(Boolean).join(' '), priority: 1 });
    }
    return notes;
  }

  async stadiumCapacity(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const stadium = await tx.facility.findUnique({ where: { saveId_clubId_kind: { saveId, clubId, kind: stadiumKind } } });
    if (!stadium) return BigInt(stadiumSeatsPerLevel);
    const partial = await tx.capitalProject.aggregate({
      where: { saveId, facilityId: stadium.id, targetLevel: stadium.level + 1, stageKey: { not: null }, completedOn: { not: null } },
      _sum: { addedSeats: true },
    });
    return BigInt(stadium.level * stadiumSeatsPerLevel + (partial._sum.addedSeats ?? 0));
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const facilities = await this.db.facility.findMany({ where: { saveId, clubId }, orderBy: { kind: 'asc' } });
    return facilities.map(({ id, name, kind, level }) => ({
      id, label: name, detail: kind, value: `Nível ${level}`, valueKind: 'text',
    }));
  }
}

@Module({ imports: [FinanceModule], providers: [FacilitiesService], exports: [FacilitiesService] })
export class FacilitiesModule {}
