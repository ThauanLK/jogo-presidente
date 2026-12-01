import type { OverviewItem } from '@jogo/api-client';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../persistence/prisma.service';
import { dateKey } from '../../../persistence/save-access';
import { availableBudget, budgetLabels } from '../domain/budget';
import { readBalances } from '../infrastructure/finance.read';

@Injectable()
export class FinanceService {
  constructor(private readonly db: PrismaService) {}

  async dashboard(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const { cashCents, budgets } = await readBalances(db, saveId, clubId);
    const football = budgets.find(({ category }) => category === 'football');
    return {
      cashCents: cashCents.toString(),
      footballBudgetCents: (football ? availableBudget(football) : 0n).toString(),
    };
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const [{ cashCents, budgets }, entries] = await this.db.$transaction(async (tx) => Promise.all([
      readBalances(tx, saveId, clubId),
      tx.ledgerEntry.findMany({ where: { saveId, clubId }, orderBy: [{ gameDate: 'desc' }, { source: 'asc' }], take: 20 }),
    ]), { isolationLevel: 'RepeatableRead' });
    return [
      { id: 'cash', label: 'Caixa', detail: 'Saldo dos lançamentos realizados', value: cashCents.toString(), valueKind: 'money' },
      ...budgets.map((budget): OverviewItem => ({
        id: budget.id,
        label: budgetLabels[budget.category] ?? budget.category,
        detail: 'Verba disponível para novos compromissos',
        value: availableBudget(budget).toString(),
        valueKind: 'money',
      })),
      ...entries.map(({ id, description, gameDate, amountCents }): OverviewItem => ({
        id, label: description, detail: dateKey(gameDate), value: amountCents.toString(), valueKind: 'money',
      })),
    ];
  }

  async recordMatchday(
    tx: Prisma.TransactionClient,
    saveId: string,
    clubId: string,
    gameDate: Date,
    { payroll, homeMatches, stadiumCapacity, fanSupport }: {
      payroll: bigint;
      homeMatches: { id: string; away: { name: string } }[];
      stadiumCapacity: bigint;
      fanSupport: number;
    },
  ) {
    const gatePerGame = (stadiumCapacity * BigInt(45 + Math.floor(fanSupport / 2)) / 100n) * 4_500n;
    const entries: Prisma.LedgerEntryCreateManyInput[] = homeMatches.map(({ id, away }) => ({
      saveId, clubId, gameDate, source: `gate:${id}`, description: `Bilheteria contra ${away.name}`, amountCents: gatePerGame,
    }));
    if (payroll > 0n) entries.push({
      saveId, clubId, gameDate, source: `payroll:${dateKey(gameDate)}`, description: 'Folha de pagamento', amountCents: -payroll,
    });
    if (entries.length) await tx.ledgerEntry.createMany({ data: entries });
    return { payrollCents: payroll.toString(), gateCents: (gatePerGame * BigInt(homeMatches.length)).toString() };
  }
}
