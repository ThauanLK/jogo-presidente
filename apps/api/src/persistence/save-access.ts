import { Injectable } from '@nestjs/common';
import { apiError } from '../errors';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from './prisma.service';

export const summaryInclude = {
  clock: true,
  clubs: { where: { isManaged: true }, take: 1 },
} satisfies Prisma.GameSaveInclude;

export type SaveRecord = Prisma.GameSaveGetPayload<{ include: typeof summaryInclude }>;

@Injectable()
export class SaveAccess {
  constructor(private readonly db: PrismaService) {}

  async lock(ownerId: string, id: string, tx: Prisma.TransactionClient) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "GameSave" WHERE "id" = ${id}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE
    `;
    if (!rows.length) throw apiError(404, 'SAVE_NOT_FOUND', 'Jogo salvo não encontrado.');
  }

  async get(ownerId: string, id: string, db: Pick<Prisma.TransactionClient, 'gameSave'> = this.db) {
    const save = await db.gameSave.findUnique({ where: { id, ownerId }, include: summaryInclude });
    if (!save) throw apiError(404, 'SAVE_NOT_FOUND', 'Jogo salvo não encontrado.');
    return save;
  }
}

export function managedClub(save: SaveRecord) {
  const club = save.clubs[0];
  if (!club) throw new Error(`O save ${save.id} está sem clube gerenciado.`);
  return club;
}

export function currentDate(save: SaveRecord) {
  if (!save.clock) throw new Error(`O save ${save.id} está sem data de jogo.`);
  return save.clock.currentDate;
}

export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
