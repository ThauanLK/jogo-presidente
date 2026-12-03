import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { dateKey } from '../../persistence/save-access';
import type { EventsService } from '../events/events.module';
import { startPlayerContract, yearEnd } from './player-contracts';

export const academyPotential = (id: string) => 82 + parseInt(id.slice(2, 4), 16) % 10;
export const academyRole = 'Atleta da base';
export const academyFacilityKind = 'Centro de treinamento da base';
export const promotionSkill = 55;
export const promotionAppearances = 2;

const names = ['Adriano', 'Bruno', 'Daniel', 'Enzo', 'Felipe', 'Gabriel', 'Hugo', 'Ícaro', 'João', 'Leandro', 'Marcelo', 'Nicolas'];
const surnames = ['Azevedo', 'Cardoso', 'Freitas', 'Moraes', 'Pereira', 'Ramos', 'Santiago', 'Silveira'];
const positions = ['Zagueiro', 'Meia', 'Atacante', 'Goleiro', 'Lateral'];

export async function generateAcademy(tx: Prisma.TransactionClient, saveId: string, clubId: string, seed: string, date: Date, level = 1) {
  const season = date.getUTCFullYear();
  const semester = Number(date.getUTCMonth() >= 6);
  const rotation = createHash('sha256').update(`${seed}:academy:${season}:${semester}`).digest();
  const players = await tx.person.createManyAndReturn({
    data: positions.slice(0, 3 + Math.min(2, level - 1)).map((position, index) => {
      const technique = 50 + rotation[index + 1] % 5;
      const fitness = 50 + rotation[index + 4] % 5;
      return {
        saveId, clubId, role: academyRole, position, name: `${names[(rotation[0] + index) % names.length]} ${surnames[rotation[8 + index] % surnames.length]}`,
        skill: Math.round((technique + fitness) / 2), technique, fitness, academyJoinedOn: date, weeklyWageCents: 0n,
      };
    }),
    select: { id: true, skill: true, technique: true, fitness: true },
  });
  await tx.academySeasonStat.createMany({ data: players.map(({ id, skill, technique, fitness }) => ({
    saveId, playerId: id, season, initialSkill: skill, finalSkill: skill, technique: technique!, fitness: fitness!,
  })) });
}

@Injectable()
export class AcademyService {
  async processDay(tx: Prisma.TransactionClient, saveId: string, clubId: string, seed: string, gameDate: Date): Promise<Parameters<EventsService['recordDay']>[3]> {
    if (gameDate.getUTCDate() !== 1) return [];

    const season = gameDate.getUTCFullYear();
    const [facility, athletes] = await Promise.all([
      tx.facility.findUnique({ where: { saveId_clubId_kind: { saveId, clubId, kind: academyFacilityKind } }, select: { level: true } }),
      tx.person.findMany({ where: { saveId, clubId, active: true, role: academyRole }, orderBy: { id: 'asc' } }),
    ]);
    const level = facility?.level ?? 1;
    const bonus = Math.min(3, level - 1);
    for (const player of athletes) {
      const sample = createHash('sha256').update(`${seed}:training:${player.id}:${dateKey(gameDate)}`).digest();
      const technique = Math.min(academyPotential(player.id), (player.technique ?? player.skill) + 1 + sample[0] % 2 + bonus);
      const fitness = Math.min(academyPotential(player.id), (player.fitness ?? player.skill) + 1 + sample[1] % 2 + bonus);
      const skill = Math.round((technique + fitness) / 2);
      const goals = sample[2] % (player.position === 'Atacante' ? 3 : 2);
      const assists = sample[3] % (player.position === 'Zagueiro' ? 2 : 3);
      const data = { finalSkill: skill, technique, fitness };
      const key = { saveId, playerId: player.id, season };
      await tx.person.update({ where: { id: player.id }, data: { skill, technique, fitness } });
      await tx.academySeasonStat.upsert({
        where: { saveId_playerId_season: key },
        create: { ...key, ...data, initialSkill: player.skill, appearances: 1, goals, assists },
        update: { ...data, appearances: { increment: 1 }, goals: { increment: goals }, assists: { increment: assists } },
      });
    }
    const semesterStart = new Date(Date.UTC(season, gameDate.getUTCMonth() >= 6 ? 6 : 0, 1));
    const cohort = await tx.person.count({
      where: { saveId, academyJoinedOn: { gte: semesterStart, lte: gameDate },
        OR: [{ clubId }, { contracts: { some: { clubId } } }] },
    });
    if (cohort > 0) return [];
    await generateAcademy(tx, saveId, clubId, seed, gameDate, level);
    return [{ type: 'academy.intake', title: 'Captação da base',
      message: `${3 + Math.min(2, level - 1)} atletas chegaram às categorias de base. Acompanhe a evolução em Clube.` }];
  }

  async promote(tx: Prisma.TransactionClient, saveId: string, clubId: string, playerId: string, gameDate: Date) {
    const player = await tx.person.findFirst({
      where: { saveId, clubId, id: playerId, active: true, role: academyRole },
    });
    if (!player) throw apiError(404, 'ACADEMY_PLAYER_NOT_FOUND', 'Atleta da base não encontrado neste clube.');
    const { _sum } = await tx.academySeasonStat.aggregate({ where: { saveId, playerId }, _sum: { appearances: true } });
    if (player.skill < promotionSkill || (_sum.appearances ?? 0) < promotionAppearances) {
      throw apiError(422, 'PLAYER_NOT_READY', 'A promoção exige força 55 e pelo menos dois jogos pela base.');
    }
    const weeklyWageCents = 300_000n + BigInt(player.skill) * 5_000n;
    await tx.person.update({
      where: { id: playerId }, data: { role: 'Jogador', academyPromotedOn: gameDate, weeklyWageCents, marketValueCents: BigInt(player.skill) * 110_000n },
    });
    await startPlayerContract(tx, { saveId, playerId, clubId, startsOn: gameDate, endsOn: yearEnd(gameDate, 1), autoRenew: true, weeklyWageCents });
    return `${player.name} foi promovido ao elenco profissional com força ${player.skill}.`;
  }
}
