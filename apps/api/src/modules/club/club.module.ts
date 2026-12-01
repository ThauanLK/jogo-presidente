import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class ClubService {
  constructor(private readonly db: PrismaService) {}

  async turnInputs(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const clubs = await tx.person.groupBy({ by: ['clubId'], where: { saveId }, _avg: { skill: true }, _count: true });
    const staffCount = clubs.find((club) => club.clubId === clubId)?._count ?? 0;
    return {
      strengths: new Map(clubs.map(({ clubId, _avg }) => [clubId, Math.round(_avg.skill ?? 60)])),
      weeklyPayrollCents: BigInt(staffCount) * 800_000n,
    };
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const staff = await this.db.person.findMany({ where: { saveId, clubId }, orderBy: { name: 'asc' } });
    return staff.map(({ id, name, role, skill }) => ({
      id, label: name, detail: role, value: String(skill), valueKind: 'score',
    }));
  }
}

@Module({ providers: [ClubService], exports: [ClubService] })
export class ClubModule {}
