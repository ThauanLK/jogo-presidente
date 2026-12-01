import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';

const coachingRoles = ['Treinador', 'Treinadora'];

export const coachCandidates = [
  { id: 'marina-costa', name: 'Marina Costa', role: 'Treinadora', skill: 74, weeklyWageCents: '1200000', feeCents: '4500000', fanChange: 2, boardChange: 1 },
  { id: 'andre-bastos', name: 'André Bastos', role: 'Treinador', skill: 84, weeklyWageCents: '2200000', feeCents: '12000000', fanChange: 5, boardChange: -2 },
  { id: 'lia-monteiro', name: 'Lia Monteiro', role: 'Treinadora', skill: 66, weeklyWageCents: '650000', feeCents: '1800000', fanChange: -1, boardChange: 3 },
];

@Injectable()
export class ClubService {
  constructor(private readonly db: PrismaService) {}

  async turnInputs(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const staff = await tx.person.findMany({ where: { saveId, active: true }, select: { clubId: true, role: true, skill: true, weeklyWageCents: true } });
    const clubs = new Map<string, { skill: number; weight: number }>();
    let weeklyPayrollCents = 0n;
    for (const person of staff) {
      // O comando técnico tem peso dobrado na força usada para simular partidas.
      const weight = coachingRoles.includes(person.role) ? 2 : 1;
      const club = clubs.get(person.clubId) ?? { skill: 0, weight: 0 };
      club.skill += person.skill * weight;
      club.weight += weight;
      clubs.set(person.clubId, club);
      if (person.clubId === clubId) weeklyPayrollCents += person.weeklyWageCents;
    }
    return {
      strengths: new Map([...clubs].map(([id, { skill, weight }]) => [id, Math.round(skill / weight)])),
      weeklyPayrollCents,
    };
  }

  async currentCoach(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const coach = await db.person.findFirst({ where: { saveId, clubId, active: true, role: { in: coachingRoles } } });
    return coach ? { name: coach.name, skill: coach.skill, weeklyWageCents: coach.weeklyWageCents.toString() } : null;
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
    const staff = await this.db.person.findMany({ where: { saveId, clubId, active: true }, orderBy: { name: 'asc' } });
    return staff.map(({ id, name, role, skill }) => ({
      id, label: name, detail: role, value: String(skill), valueKind: 'score',
    }));
  }
}

@Module({ providers: [ClubService], exports: [ClubService] })
export class ClubModule {}
