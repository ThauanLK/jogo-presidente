import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { monthlyWage } from '../finance/domain/payroll';
import { academyPotential, academyRole, AcademyService, promotionAppearances, promotionSkill } from './academy';
import { PlayerContracts, startPlayerContract, yearEnd } from './player-contracts';
import { dateKey } from '../../persistence/save-access';
import { addDays } from '../competitions/league';

const coachingRoles = ['Treinador', 'Treinadora'];

export const coachCandidates = [
  { id: 'marina-costa', name: 'Marina Costa', role: 'Treinadora', skill: 74, weeklyWageCents: '1200000', feeCents: '4500000', fanChange: 2, boardChange: 1 },
  { id: 'andre-bastos', name: 'André Bastos', role: 'Treinador', skill: 84, weeklyWageCents: '2200000', feeCents: '12000000', fanChange: 5, boardChange: -2 },
  { id: 'lia-monteiro', name: 'Lia Monteiro', role: 'Treinadora', skill: 66, weeklyWageCents: '650000', feeCents: '1800000', fanChange: -1, boardChange: 3 },
];

@Injectable()
export class ClubService {
  constructor(private readonly db: PrismaService) {}

  async turnInputs(tx: Prisma.TransactionClient, saveId: string) {
    const [staff, training] = await Promise.all([
      tx.person.findMany({ where: { saveId, active: true, role: { not: academyRole } }, select: { clubId: true, role: true, skill: true } }),
      tx.facility.findMany({ where: { saveId, kind: 'Centro de treinamento profissional' }, select: { clubId: true, level: true } }),
    ]);
    const bonuses = new Map(training.map(({ clubId, level }) => [clubId, (level - 1) * 2]));
    const clubs = new Map<string, { skill: number; weight: number }>();
    for (const person of staff) {
      // O comando técnico tem peso dobrado na força usada para simular partidas.
      const weight = coachingRoles.includes(person.role) ? 2 : 1;
      const club = clubs.get(person.clubId) ?? { skill: 0, weight: 0 };
      club.skill += person.skill * weight;
      club.weight += weight;
      clubs.set(person.clubId, club);
    }
    return {
      strengths: new Map([...clubs].map(([id, { skill, weight }]) => [id, Math.min(100, Math.round(skill / weight) + (bonuses.get(id) ?? 0))])),
    };
  }

  async transferPlayer(tx: Prisma.TransactionClient, saveId: string, playerId: string, from: string, to: string, gameDate: Date) {
    const updated = await tx.person.updateMany({
      where: { saveId, id: playerId, clubId: from, active: true, position: { not: null }, role: { not: academyRole } }, data: { clubId: to, role: 'Jogador' },
    });
    if (updated.count !== 1) throw apiError(409, 'PLAYER_CHANGED', 'O vínculo do jogador mudou desde a negociação.');
    const { weeklyWageCents } = await tx.person.findUniqueOrThrow({ where: { id: playerId }, select: { weeklyWageCents: true } });
    await tx.playerContract.updateMany({ where: { saveId, playerId, clubId: from, closedOn: null },
      data: { closedOn: gameDate, endReason: 'transferred' } });
    await startPlayerContract(tx, { saveId, playerId, clubId: to, startsOn: gameDate, endsOn: yearEnd(gameDate, 1), autoRenew: true, weeklyWageCents });
  }

  async career(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date) {
    const players = await tx.person.findMany({
      where: { saveId, position: { not: null }, OR: [{ clubId }, { contracts: { some: { clubId } } }] },
      include: {
        academyStats: { orderBy: { season: 'desc' } },
        contracts: { include: { club: { select: { name: true } } }, orderBy: [{ startsOn: 'desc' }, { id: 'asc' }] },
        loans: { where: { returnedOn: null }, take: 1, select: { destinationId: true, originId: true, returnsOn: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return players.map((player) => {
      const active = player.contracts.find(({ closedOn }) => !closedOn);
      const current = active?.clubId === clubId ? active : undefined;
      const loan = player.loans[0];
      const inAcademy = player.role === academyRole;
      const games = player.academyStats.reduce((total, stat) => total + stat.appearances, 0);
      return {
        age: gameDate.getUTCFullYear() - (player.academyJoinedOn?.getUTCFullYear() ?? 2027)
          + (player.academyJoinedOn ? 15 + parseInt(player.id.slice(0,2),16) % 3 : 19 + parseInt(player.id.slice(0,2),16) % 15),
        potential: player.academyJoinedOn ? academyPotential(player.id) : Math.min(99, player.skill + parseInt(player.id.slice(2,4),16) % 12),
        monthlyWageCents: monthlyWage(player.weeklyWageCents).toString(),
        marketValueCents: player.marketValueCents?.toString() ?? null,
        renewalPending: Boolean(current?.autoRenew && current.renewalOfferedOn),
        id: player.id, name: player.name, position: player.position!, skill: player.skill, technique: player.technique, fitness: player.fitness,
        status: inAcademy ? 'academy' : loan?.destinationId === clubId ? 'loaned-in' : loan?.originId === clubId ? 'loaned-out'
          : current ? 'professional' : active ? 'transferred' : 'released',
        loanReturnsOn: loan ? dateKey(loan.returnsOn) : null,
        joinedOn: player.academyJoinedOn ? dateKey(player.academyJoinedOn) : null,
        promotedOn: player.academyPromotedOn ? dateKey(player.academyPromotedOn) : null,
        canPromote: inAcademy && player.skill >= promotionSkill && games >= promotionAppearances,
        canRenew: Boolean(current && current.endsOn <= addDays(gameDate, 60) && current.endsOn >= gameDate),
        contractId: current?.id ?? null,
        contracts: player.contracts.map(({ id, club, startsOn, endsOn, closedOn, endReason, autoRenew, signingBonusCents, weeklyWageCents }) => ({
          id, clubName: club.name, startsOn: dateKey(startsOn), endsOn: dateKey(endsOn), closedOn: closedOn ? dateKey(closedOn) : null,
          endReason, autoRenew, signingBonusCents: signingBonusCents.toString(), monthlyWageCents: monthlyWage(weeklyWageCents).toString(),
        })),
        academyStats: player.academyStats.map(({ season, appearances, goals, assists, initialSkill, finalSkill, technique, fitness }) => ({
          season, appearances, goals, assists, initialSkill, finalSkill, technique, fitness,
        })),
      } as const;
    });
  }

  async currentCoach(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const coach = await db.person.findFirst({ where: { saveId, clubId, active: true, role: { in: coachingRoles } } });
    return coach ? {
      name: coach.name, skill: coach.skill, weeklyWageCents: coach.weeklyWageCents.toString(),
      monthlyWageCents: monthlyWage(coach.weeklyWageCents).toString(),
    } : null;
  }

  async appointCoach(tx: Prisma.TransactionClient, saveId: string, clubId: string, candidate: typeof coachCandidates[number]) {
    const current = await this.currentCoach(tx, saveId, clubId);
    if (current?.name === candidate.name) throw apiError(422, 'COACH_ALREADY_ACTIVE', 'Essa pessoa já comanda o clube.');
    await tx.person.updateMany({ where: { saveId, clubId, active: true, role: { in: coachingRoles } }, data: { active: false } });
    await tx.person.create({ data: {
      saveId, clubId, name: candidate.name, role: candidate.role, skill: candidate.skill, weeklyWageCents: BigInt(candidate.weeklyWageCents),
    } });
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const staff = await this.db.person.findMany({ where: { saveId, clubId, active: true, role: { not: academyRole } }, orderBy: { name: 'asc' } });
    return staff.map(({ id, name, role, position, skill }) => ({
      id, label: name, detail: position ? `${position} · ${role}` : role, value: String(skill), valueKind: 'score',
    }));
  }
}

@Module({ providers: [ClubService, PlayerContracts, AcademyService], exports: [ClubService, PlayerContracts, AcademyService] })
export class ClubModule {}
