import type { Prisma } from '../../generated/prisma/client';

export const supportersEvent = {
  kind: 'supporters-meeting',
  type: 'supporters.request',
  title: 'Encontro com a torcida',
  message: 'A associação de torcedores pediu uma reunião aberta com a presidência.',
};

export const supporterResponses = [
  { id: 'organize-meeting', label: 'Organizar o encontro', costCents: '3000000', fanChange: 6, boardChange: 1 },
  { id: 'publish-statement', label: 'Publicar um comunicado', costCents: '0', fanChange: 2, boardChange: 0 },
];

export async function createSupportersDecision(tx: Prisma.TransactionClient, saveId: string, gameDate: Date) {
  const { kind, ...message } = supportersEvent;
  const event = await tx.gameEvent.create({ data: { ...message, saveId, gameDate, category: 'supporters', priority: 1 } });
  await tx.eventDecision.create({ data: { saveId, eventId: event.id, kind } });
}
