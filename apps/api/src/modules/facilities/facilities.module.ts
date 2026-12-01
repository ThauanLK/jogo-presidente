import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';

@Injectable()
export class FacilitiesService {
  constructor(private readonly db: PrismaService) {}

  async stadiumCapacity(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const stadium = await tx.facility.findUnique({ where: { saveId_clubId_kind: { saveId, clubId, kind: 'Estádio' } } });
    return BigInt(stadium?.level ?? 1) * 3_500n;
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const facilities = await this.db.facility.findMany({ where: { saveId, clubId }, orderBy: { kind: 'asc' } });
    return facilities.map(({ id, name, kind, level }) => ({
      id, label: name, detail: kind, value: `Nível ${level}`, valueKind: 'text',
    }));
  }
}

@Module({ providers: [FacilitiesService], exports: [FacilitiesService] })
export class FacilitiesModule {}
