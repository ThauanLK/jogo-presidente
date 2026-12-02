import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey, SaveAccess } from '../../persistence/save-access';
import { PrismaService } from '../../persistence/prisma.service';
import { supporterResponses, supportersEvent } from './supporters-decision';
import type { InboxDto, MessageCategory, ReadMessageDto } from './inbox.dto';

function classify(type: string): { category: MessageCategory; priority: number } {
  if (type.startsWith('supporters.') || ['stakeholders.matchday', 'presidency.event'].includes(type)) {
    return { category: 'supporters', priority: Number(type === 'supporters.request') };
  }
  if (type.startsWith('finance.') || ['presidency.reserve', 'presidency.budget'].includes(type)) return { category: 'financial', priority: 0 };
  if (type === 'presidency.coach') return { category: 'hiring', priority: 1 };
  if (type === 'presidency.contract' || type.startsWith('contracts.')) return { category: 'hiring', priority: 0 };
  if (type === 'presidency.market' || type.startsWith('market.')) return { category: 'hiring', priority: 0 };
  if (type === 'presidency.facility' || type.startsWith('facility.')) return { category: 'financial', priority: 0 };
  if (type === 'league.result' || type.startsWith('press.')) return { category: 'press', priority: 0 };
  if (type.startsWith('injuries.')) return { category: 'injuries', priority: 1 };
  if (type.startsWith('academy.') || type === 'presidency.academy') return { category: 'academy', priority: 0 };
  if (type.startsWith('sponsors.') || type === 'presidency.sponsor') return { category: 'sponsors', priority: 0 };
  return { category: 'board', priority: Number(type === 'league.objective') };
}

@Injectable()
export class EventsService {
  constructor(private readonly db: PrismaService, private readonly access: SaveAccess) {}

  async recordDay(
    tx: Prisma.TransactionClient,
    saveId: string,
    gameDate: Date,
    notes: { type: string; title: string; message: string; priority?: number }[],
  ) {
    if (notes.length) await tx.gameEvent.createMany({ data: notes.map((note) => ({ ...classify(note.type), ...note, saveId, gameDate })) });
  }

  inbox(ownerId: string, saveId: string, category: MessageCategory | undefined, requestedPage: number): Promise<InboxDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      const where = { saveId, ...(category && { category }) };
      const [total, unreadCount] = await Promise.all([
        tx.gameEvent.count({ where }), tx.gameEvent.count({ where: { saveId, readAt: null } }),
      ]);
      const pageSize = 20;
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, pageCount);
      const messages = await tx.gameEvent.findMany({
        where, include: { decision: true }, skip: (page - 1) * pageSize, take: pageSize,
        orderBy: [{ priority: 'desc' }, { gameDate: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      });
      return {
        revision: save.revision, unreadCount, page, pageCount,
        messages: messages.map(({ id, title, message, gameDate, category, priority, readAt, decision }) => ({
          id, title, message, gameDate: dateKey(gameDate), category: category as MessageCategory, priority,
          readAt: readAt?.toISOString() ?? null,
          decision: decision?.kind === supportersEvent.kind ? { answer: decision.answer, options: supporterResponses } : null,
        })),
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  markRead(ownerId: string, saveId: string, id: string): Promise<ReadMessageDto> {
    return this.db.$transaction(async (tx) => {
      await this.access.get(ownerId, saveId, tx);
      await tx.gameEvent.updateMany({ where: { saveId, id, readAt: null }, data: { readAt: new Date() } });
      const item = await tx.gameEvent.findUnique({ where: { saveId_id: { saveId, id } }, select: { id: true, readAt: true } });
      if (!item?.readAt) throw apiError(404, 'MESSAGE_NOT_FOUND', 'Mensagem não encontrada neste jogo.');
      return { id: item.id, readAt: item.readAt.toISOString() };
    });
  }

  async overview(saveId: string): Promise<OverviewItem[]> {
    const events = await this.db.gameEvent.findMany({
      where: { saveId }, orderBy: [{ gameDate: 'desc' }, { id: 'asc' }], take: 50,
      include: { decision: { select: { answer: true } } },
    });
    return events.map(({ id, title, message, gameDate, decision }) => ({
      id, label: title, detail: decision && !decision.answer ? `${message} Resposta pendente.` : message,
      value: dateKey(gameDate), valueKind: 'date',
    }));
  }

  async decisions(db: Prisma.TransactionClient, saveId: string) {
    const items = await db.eventDecision.findMany({ where: { saveId, kind: supportersEvent.kind }, include: { event: true } });
    return items.map(({ event, answer }) => ({
      id: event.id, title: event.title, message: event.message, gameDate: dateKey(event.gameDate), answer, options: supporterResponses,
    }));
  }

  async answer(tx: Prisma.TransactionClient, saveId: string, eventId: string, option: string) {
    const item = await tx.eventDecision.findUnique({ where: { saveId_eventId: { saveId, eventId } } });
    if (item?.kind !== supportersEvent.kind) throw apiError(404, 'EVENT_NOT_FOUND', 'Evento não encontrado neste jogo.');
    if (item.answer) throw apiError(409, 'EVENT_ALREADY_ANSWERED', 'Este evento já recebeu uma resposta.');
    const response = supporterResponses.find(({ id }) => option === id);
    if (!response) throw apiError(400, 'INVALID_DECISION', 'Escolha uma resposta válida para este evento.');
    await tx.eventDecision.update({ where: { saveId_eventId: { saveId, eventId } }, data: { answer: response.id } });
    return response;
  }
}

@Module({ providers: [EventsService], exports: [EventsService] })
export class EventsModule {}
